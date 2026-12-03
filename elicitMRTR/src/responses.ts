export const json = (data: unknown) => ({
    content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }],
});

export const toolError = (message: string) => ({
    isError: true as const,
    content: [{ type: "text" as const, text: `Error: ${message}` }],
});