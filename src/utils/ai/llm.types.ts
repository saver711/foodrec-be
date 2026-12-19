export const ChatRole = {
  SYSTEM: "system",
  USER: "user",
  ASSISTANT: "assistant",
  TOOL: "tool"
} as const

export type ToolCall = {
  id: string
  type: "function"
  function: { name: string; arguments: string }
}

export type AssistantMessage = {
  role: typeof ChatRole.ASSISTANT
  content: string | null
  tool_calls?: ToolCall[]
}

export type ChatMessage =
  | { role: typeof ChatRole.SYSTEM | typeof ChatRole.USER; content: string }
  | AssistantMessage
  | { role: typeof ChatRole.TOOL; tool_call_id: string; content: string }

export type ToolDefinition = {
  type: "function"
  function: { name: string; description: string; parameters: object }
}
