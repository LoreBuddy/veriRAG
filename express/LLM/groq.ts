const apiKey = process.env.GROQ_API_KEY;
if (!apiKey) throw new Error("GROQ_API_KEY is missing from express/.env");

const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
        authorization: `Bearer ${apiKey}`,
        "content-type": "application/json",
    },
    body: JSON.stringify({
        model: "openai/gpt-oss-120b",
        messages: [{ role: "user", content: "Toronto Weather" }],
    }),
});

if (!response.ok) throw new Error(await response.text());

const data = await response.json() as {
    choices?: Array<{ message?: { content?: string | null } }>;
};
const answer = data.choices?.[0]?.message?.content;
if (!answer) throw new Error("Groq returned no text.");

console.log(answer);
