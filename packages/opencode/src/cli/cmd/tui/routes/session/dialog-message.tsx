import { createMemo } from "solid-js"
import { useSync } from "@tui/context/sync"
import { DialogSelect } from "@tui/ui/dialog-select"
import { useSDK } from "@tui/context/sdk"
import { useRoute } from "@tui/context/route"
import { Clipboard } from "@tui/util/clipboard"
import { extractPromptInfo, type PromptInfo } from "@tui/component/prompt/history"

export function DialogMessage(props: {
  messageID: string
  sessionID: string
  setPrompt?: (prompt: PromptInfo) => void
}) {
  const sync = useSync()
  const sdk = useSDK()
  const message = createMemo(() => sync.data.message[props.sessionID]?.find((x) => x.id === props.messageID))
  const route = useRoute()

  const messages = createMemo(() => sync.data.message[props.sessionID] ?? [])
  const pending = createMemo(() => messages().findLast((x) => x.role === "assistant" && !x.time.completed)?.id)
  const queued = createMemo(() => {
    const msg = message()
    return msg && pending() && msg.id > pending()!
  })

  return (
    <DialogSelect
      title="Message Actions"
      options={
        queued()
          ? [
              {
                title: "Cancel",
                value: "message.cancel",
                description: "cancel queued message",
                onSelect: async (dialog) => {
                  const msg = message()
                  if (!msg) return

                  if (props.setPrompt) {
                    const parts = sync.data.part[msg.id] ?? []
                    props.setPrompt(extractPromptInfo(parts))
                  }

                  await sdk.client.session
                    .cancel({
                      sessionID: props.sessionID,
                      messageID: msg.id,
                    })
                    .catch(() => {})

                  dialog.clear()
                },
              },
              {
                title: "Copy",
                value: "message.copy",
                description: "message text to clipboard",
                onSelect: async (dialog) => {
                  const msg = message()
                  if (!msg) return

                  const parts = sync.data.part[msg.id] ?? []
                  const text = parts.reduce((agg, part) => {
                    if (part.type === "text" && !part.synthetic) agg += part.text
                    return agg
                  }, "")

                  await Clipboard.copy(text)
                  dialog.clear()
                },
              },
            ]
          : [
              {
                title: "Revert",
                value: "session.revert",
                description: "undo messages and file changes",
                onSelect: (dialog) => {
                  const msg = message()
                  if (!msg) return

                  sdk.client.session.revert({
                    sessionID: props.sessionID,
                    messageID: msg.id,
                  })

                  if (props.setPrompt) {
                    const parts = sync.data.part[msg.id]
                    props.setPrompt(extractPromptInfo(parts))
                  }

                  dialog.clear()
                },
              },
              {
                title: "Copy",
                value: "message.copy",
                description: "message text to clipboard",
                onSelect: async (dialog) => {
                  const msg = message()
                  if (!msg) return

                  const parts = sync.data.part[msg.id]
                  const text = parts.reduce((agg, part) => {
                    if (part.type === "text" && !part.synthetic) agg += part.text
                    return agg
                  }, "")

                  await Clipboard.copy(text)
                  dialog.clear()
                },
              },
              {
                title: "Fork",
                value: "session.fork",
                description: "create a new session",
                onSelect: async (dialog) => {
                  const result = await sdk.client.session.fork({
                    sessionID: props.sessionID,
                    messageID: props.messageID,
                  })
                  const initialPrompt = (() => {
                    const msg = message()
                    if (!msg) return undefined
                    const parts = sync.data.part[msg.id]
                    return extractPromptInfo(parts)
                  })()
                  route.navigate({
                    sessionID: result.data!.id,
                    type: "session",
                    initialPrompt,
                  })
                  dialog.clear()
                },
              },
            ]
      }
    />
  )
}
