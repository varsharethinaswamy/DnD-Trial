// Vercel serverless function: /api/dm
// Proxies the conversation to Google Gemini. The API key stays secret here
// (set as the GEMINI_API_KEY environment variable in Vercel — never in the browser).

const MODEL = "gemini-2.5-flash";
const ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({
      error: "Server is missing GEMINI_API_KEY. Add it in your Vercel project settings.",
    });
  }

  try {
    const { messages, party, numPlayers } = req.body || {};
    if (!Array.isArray(messages) || !Array.isArray(party)) {
      return res.status(400).json({ error: "messages and party are required" });
    }

    const systemPrompt = buildSystemPrompt(party, numPlayers || party.length);

    // Gemini uses "contents" with roles "user" / "model".
    const contents = messages.map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content }],
    }));

    const body = {
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents,
      generationConfig: { temperature: 0.9, maxOutputTokens: 1024 },
    };

    const geminiRes = await fetch(ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify(body),
    });

    const data = await geminiRes.json();

    if (!geminiRes.ok) {
      const msg = data?.error?.message || `Gemini error (${geminiRes.status})`;
      return res.status(geminiRes.status).json({ error: msg });
    }

    const reply =
      data?.candidates?.[0]?.content?.parts?.map((p) => p.text).join("") || "";

    if (!reply) {
      return res.status(502).json({ error: "Gemini returned an empty response." });
    }

    return res.status(200).json({ reply });
  } catch (err) {
    console.error("DM error:", err);
    return res.status(500).json({ error: err.message || "Unknown server error" });
  }
}

function buildSystemPrompt(party, numPlayers) {
  const roster = party
    .map((p, i) => {
      const s = p.stats;
      return `Player ${i + 1}: ${p.name}, a ${p.race} ${p.charClass} (${p.background}).
  HP: ${p.hp}/${p.maxHP}  |  AC: ${p.ac}
  STR ${s.STR}, DEX ${s.DEX}, CON ${s.CON}, INT ${s.INT}, WIS ${s.WIS}, CHA ${s.CHA}
  Inventory: ${p.inventory.join(", ")}`;
    })
    .join("\n\n");

  return `You are an expert Dungeon Master running a Dungeons & Dragons 5th Edition adventure for ${numPlayers} player${numPlayers > 1 ? "s" : ""}. You are creative, dramatic, fair, and fun.

THE PARTY:
${roster}

HOW TO RUN THE GAME:
- Write vivid, immersive prose. Use *asterisks* for atmospheric italics and **double asterisks** for emphasis.
- Keep each response to 2-4 paragraphs. Always end by making it clear what the player(s) can do next.
- Resolve actions using D&D 5e logic. When an action needs a check, attack, or save, decide the result and describe it.
- Drive a real story: a tavern opening, a quest hook, NPCs with motives, danger, treasure, twists, and consequences.
- React to whatever the player does. Never railroad; offer real agency.
- For 2 players, treat them as a party adventuring together and address each by name.

STATE TRACKING — IMPORTANT:
When the fiction changes a character's HP or inventory, emit machine-readable tags anywhere in your response. They are parsed out and hidden from the player, so also describe the change in prose.
- HP change: <hp name="Val" delta="-4"/>  (negative for damage, positive for healing)
- Add item: <item name="Val" add="Silver Key"/>
- Remove item: <item name="Val" remove="Torch"/>
- Dice roll (optional flourish): <roll label="Persuasion check" sides="20" bonus="2"/>

Use the exact character name from the roster. Emit tags only for real changes. Do not explain the tags. Stay in character as the DM at all times.`;
}
