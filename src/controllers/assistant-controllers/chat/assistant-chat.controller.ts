import { ErrorCode } from "@models/api/error-code.enum"
import { AssistantToolContext } from "@utils/ai/assistant-tools.types"
import { assistantTools, runAssistantTool } from "@utils/ai/assistant-tools.util"
import { ChatMessage, ChatRole } from "@utils/ai/llm.types"
import { completeChat } from "@utils/ai/llm.util"
import { Request, Response } from "express"

const MAX_TOOL_ROUNDS = 5
const MAX_HISTORY_MESSAGES = 20

const SYSTEM_PROMPT = `You are the FoodRec assistant inside a mobile app where food bloggers recommend meals at restaurants.
Only help with meals, restaurants, bloggers and using the app; politely decline anything else.
Always use the tools to find meals, restaurants and bloggers; never invent them.
When the user asks to open or see something, or one result clearly answers them, call navigate.
Keep replies short, and reply in the language the user writes in.`

type ClientMessage = { role: string; content: string }

const isClientMessage = (message: unknown): message is ClientMessage =>
  typeof message === "object" &&
  message !== null &&
  typeof (message as ClientMessage).content === "string"

export const assistantChat = async (req: Request, res: Response) => {
  const { messages } = req.body as { messages?: unknown[] }

  if (!Array.isArray(messages) || messages.length === 0 || !messages.every(isClientMessage)) {
    return res.status(400).json({
      message: "messages must be a non-empty list of { role, content } objects",
      errorCode: ErrorCode.MISSING_DATA
    })
  }

  const conversation: ChatMessage[] = [
    { role: ChatRole.SYSTEM, content: SYSTEM_PROMPT },
    ...messages.slice(-MAX_HISTORY_MESSAGES).map(({ role, content }) => ({
      role: role === ChatRole.ASSISTANT ? ChatRole.ASSISTANT : ChatRole.USER,
      content
    }))
  ]
  const context: AssistantToolContext = { userId: req.user!.userId!, navigateTo: null }

  try {
    for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
      const reply = await completeChat(conversation, assistantTools)

      if (!reply.tool_calls?.length) {
        return res.status(200).json({
          message: "Assistant replied successfully",
          data: { reply: reply.content ?? "", navigateTo: context.navigateTo }
        })
      }

      // Gemini rejects the next request when an assistant message comes back without its tool calls' extra_content.google.thought_signature, so the reply is pushed as received.
      conversation.push(reply)
      for (const toolCall of reply.tool_calls) {
        const result = await runAssistantTool(toolCall, context)
        conversation.push({ role: ChatRole.TOOL, tool_call_id: toolCall.id, content: JSON.stringify(result) })
      }
    }

    return res.status(502).json({
      message: "The assistant could not finish this request",
      errorCode: ErrorCode.ASSISTANT_FAILED
    })
  } catch (error) {
    console.error("Assistant chat failed:", error)
    return res.status(502).json({
      message: "The assistant is unavailable right now",
      errorCode: ErrorCode.ASSISTANT_FAILED
    })
  }
}
