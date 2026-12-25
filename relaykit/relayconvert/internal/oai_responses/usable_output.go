// ABOUTME: Classifies OpenAI Responses payloads for usable assistant output.
// ABOUTME: Detects empty-completed (reasoning-only) soft failures for multi-channel failover.
package oairesponses

import (
	"strings"

	"github.com/QuantumNous/new-api/relaykit/dto"
)

// IsUsableResponsesOutput reports whether a Responses payload contains client-usable
// assistant output: non-empty assistant message text or a tool/function call.
// Reasoning-only content is not usable.
func IsUsableResponsesOutput(resp *dto.OpenAIResponsesResponse) bool {
	if resp == nil {
		return false
	}
	if assistantMessageTextFromResponses(resp) != "" {
		return true
	}
	return hasResponsesToolCallOutput(resp)
}

// IsEmptyCompletedResponses reports a soft failure: status is completed and there is
// no usable assistant text or tool call (e.g. reasoning-only Grok completions).
// Incomplete/failed/cancelled statuses are not empty-completed.
func IsEmptyCompletedResponses(resp *dto.OpenAIResponsesResponse) bool {
	if resp == nil {
		return false
	}
	if !strings.EqualFold(resp.StatusString(), "completed") {
		return false
	}
	return !IsUsableResponsesOutput(resp)
}

func assistantMessageTextFromResponses(resp *dto.OpenAIResponsesResponse) string {
	if resp == nil || len(resp.Output) == 0 {
		return ""
	}
	var sb strings.Builder
	for _, out := range resp.Output {
		if out.Type != responsesOutputTypeMessage {
			continue
		}
		if out.Role != "" && out.Role != "assistant" {
			continue
		}
		for _, c := range out.Content {
			if c.Type == "output_text" && c.Text != "" {
				sb.WriteString(c.Text)
			}
		}
	}
	return strings.TrimSpace(sb.String())
}

func hasResponsesToolCallOutput(resp *dto.OpenAIResponsesResponse) bool {
	if resp == nil || len(resp.Output) == 0 {
		return false
	}
	for _, out := range resp.Output {
		if isResponsesToolOutputType(out.Type) {
			return true
		}
		// Image generation and hosted tool calls are usable Responses outputs even
		// though they are not mapped through the chat function-call path.
		if out.Type != "" && out.Type != responsesOutputTypeMessage && out.Type != responsesOutputTypeReasoning {
			return true
		}
	}
	return false
}
