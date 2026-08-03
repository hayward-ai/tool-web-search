"""What this component does without a usable API key.

Tavily-backed search is one export against one host, so there's little to
assert offline beyond the failure path -- but that path is the one that
matters most: an unconfigured collection is the common misconfiguration, and
the difference between "returns an error the model can read" and "traps" is
the difference between an agent recovering and a job dying.

Search results themselves need a live key and a real request: the last test
here does that, and skips unless TAVILY_API_KEY is set.

This used to live in the worker's tool_runtime tests, which ran `npm ci &&
npm run build` in this repo to get a component. It runs here now, against
`hayward-mcp` serving this collection.
"""

import os
import unittest
from pathlib import Path

from mcp_client import McpSession, ToolError, component_built, find_server


@unittest.skipUnless(find_server(), "hayward-mcp not found (set HAYWARD_MCP, or check out hayward beside this repo)")
@unittest.skipUnless(component_built(), "dist/component.wasm not built -- run `npm ci && npm run build`")
class WebSearchTest(unittest.TestCase):
    def session(self, config: dict[str, str] | None = None) -> McpSession:
        session = McpSession(workspace=Path.cwd(), config=config or {}, allow_private_network=False)
        session.__enter__()
        self.addCleanup(session.__exit__, None, None, None)
        return session

    def test_a_missing_api_key_is_an_error_not_a_trap(self):
        """A trap would take the whole tool call down with nothing the model
        could act on; an error string tells it (and the operator) exactly what
        is unconfigured."""
        with self.assertRaises(ToolError) as caught:
            self.session().call("web_search", query="anything")
        self.assertIn("no Tavily API key configured", str(caught.exception))

    def test_the_tool_is_served_with_its_schema(self):
        [tool] = self.session().list_tools()
        self.assertEqual(tool["name"], "web_search")
        self.assertIn("query", tool["inputSchema"]["properties"])

    @unittest.skipUnless(os.environ.get("TAVILY_API_KEY"), "TAVILY_API_KEY not set -- live search not exercised")
    def test_a_real_search_returns_results(self):
        session = self.session(config={"TAVILY_API_KEY": os.environ["TAVILY_API_KEY"]})
        result = session.call("web_search", query="what is webassembly", max_results=3)
        self.assertTrue(result["results"], f"no results: {result}")
        self.assertIn("url", result["results"][0])


if __name__ == "__main__":
    unittest.main()
