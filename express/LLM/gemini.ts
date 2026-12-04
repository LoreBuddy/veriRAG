const apiKey = process.env.GEMINI_API_KEY;
if (!apiKey) throw new Error("GEMINI_API_KEY is missing from express/.env");

const response = await fetch(
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-4-hydrogen:generateContent",
    {
        method: "POST",
        headers: {
            "content-type": "application/json",
            "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
            contents: [{ parts: [{ text: "Toronto Weather" }] }],
        }),
    },
);

if (!response.ok) throw new Error(await response.text());

const data = await response.json() as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
};
const answer = data.candidates?.[0]?.content?.parts?.[0]?.text;
if (!answer) throw new Error("Gemini returned no text.");

console.log(answer);
