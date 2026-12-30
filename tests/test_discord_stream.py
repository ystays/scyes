import asyncio
import unittest
from unittest.mock import AsyncMock

from langchain_core.messages import AIMessageChunk

from scyes.llm.discord_stream import render_agent_stream


class DiscordStreamTests(unittest.IsolatedAsyncioTestCase):
    async def test_provider_failure_replaces_placeholder(self):
        class ProviderError(RuntimeError):
            message = "The model is overloaded. @everyone"

        async def stream():
            yield AIMessageChunk(content=""), {}
            try:
                raise ProviderError("private provider details")
            except ProviderError as error:
                raise RuntimeError("All configured agent models are unavailable") from error

        message = AsyncMock()
        with self.assertLogs("scyes.llm.discord_stream", level="ERROR"):
            await render_agent_stream(message, AsyncMock(), stream())

        message.edit.assert_awaited_once_with(
            content="The model is overloaded. @\u200beveryone"
        )

    async def test_rate_limit_notice_is_sent_separately_when_it_does_not_fit(self):
        class RateLimitError(RuntimeError):
            message = "The project exceeded its request quota."

        async def stream():
            yield AIMessageChunk(content="a" * 2000), {}
            raise RateLimitError("private provider details")

        message, send = AsyncMock(), AsyncMock()
        with self.assertLogs("scyes.llm.discord_stream", level="ERROR"):
            await render_agent_stream(message, send, stream())

        message.edit.assert_awaited_once_with(content="a" * 2000)
        send.assert_awaited_once_with("The project exceeded its request quota.")

    async def test_provider_diagnostic_is_truncated_to_discord_limit(self):
        class ProviderError(RuntimeError):
            message = "a" * 3000

        async def stream():
            yield AIMessageChunk(content=""), {}
            raise ProviderError("raw provider payload")

        message = AsyncMock()
        with self.assertLogs("scyes.llm.discord_stream", level="ERROR"):
            await render_agent_stream(message, AsyncMock(), stream())

        message.edit.assert_awaited_once_with(content="a" * 1999 + "…")

    async def test_timeout_replaces_placeholder_and_closes_stream(self):
        closed = asyncio.Event()

        async def stream():
            try:
                yield AIMessageChunk(content=""), {}
                await asyncio.Event().wait()
            finally:
                closed.set()

        message = AsyncMock()
        with self.assertLogs("scyes.llm.discord_stream", level="WARNING"):
            await render_agent_stream(message, AsyncMock(), stream(), timeout=0)

        self.assertTrue(closed.is_set())
        message.edit.assert_awaited_once_with(
            content="The AI took too long to respond. Please try again."
        )

    async def test_reasoning_only_stream_has_a_visible_terminal_message(self):
        async def stream():
            yield AIMessageChunk(content=[{"type": "reasoning", "reasoning": "hidden"}]), {}

        message = AsyncMock()
        await render_agent_stream(message, AsyncMock(), stream())

        message.edit.assert_awaited_once_with(
            content="The AI returned no text. Please try again."
        )

    async def test_failure_after_partial_answer_preserves_text(self):
        async def stream():
            yield AIMessageChunk(content="Partial answer"), {}
            raise RuntimeError("stream interrupted")

        message = AsyncMock()
        with self.assertLogs("scyes.llm.discord_stream", level="ERROR"):
            await render_agent_stream(message, AsyncMock(), stream())

        message.edit.assert_awaited_once_with(
            content="Partial answer\n\nThe AI couldn't finish responding. Please try again."
        )

    async def test_large_text_block_is_split_without_exposing_reasoning(self):
        async def stream():
            yield AIMessageChunk(content=[
                {"type": "reasoning", "reasoning": "hidden"},
                {"type": "text", "text": "a" * 2000},
                {"type": "text", "text": "b" * 2000 + "tail"},
            ]), {}

        message, send = AsyncMock(), AsyncMock()
        await render_agent_stream(message, send, stream())

        message.edit.assert_awaited_once_with(content="a" * 2000)
        self.assertEqual([call.args[0] for call in send.await_args_list], ["b" * 2000, "tail"])
