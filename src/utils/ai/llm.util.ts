import { AssistantMessage, ChatMessage, ToolDefinition } from "./llm.types"

export const completeChat = async (messages: ChatMessage[], tools: ToolDefinition[]) => {
  const baseUrl = process.env.AI_BASE_URL || "https://generativelanguage.googleapis.com/v1beta/openai"
  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.AI_API_KEY}`
    },
    body: JSON.stringify({
      model: process.env.AI_MODEL || "gemini-3.8-flash",
      messages,
      tools
    })
  })
  if (!response.ok) {
    throw new Error(`LLM request failed with ${response.status}: ${await response.text()}`)
  }
  const completion = (await response.json()) as { choices: { message: AssistantMessage }[] }
  return completion.choices[0].message
}
