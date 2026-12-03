# Exa

Web search for the agents through [Exa](https://exa.ai/mcp): the agent searches the web and gets the content of the pages it finds, clean and ready to use, or reads a page whose address it already has.

- Server: Exa's own, reached at `https://mcp.exa.ai/mcp`. Nothing is installed or started on your computer.
- Needs HydraOps 0.1.113 or newer (the first version that keeps a connection's key in the key store).

## The key

Exa works without a key, within a free rate limit. If the agent's searches start failing because that limit was reached, a key lifts it: Exa's free plan needs no payment method and gives a monthly credit (on its pricing page today, US$10 a month, about 2,500 searches). Create one in the [Exa dashboard](https://dashboard.exa.ai/api-keys).

To use a key, type it in the connection's card, in **Add-ons → MCP servers → Exa**. It is saved in HydraOps's encrypted key store, never in the connection's entry: the agents and the Edit JSON box do not see it, and the key-proxy adds it only on the way to `mcp.exa.ai`. Without a key the request goes out with none.

Searches made with a key are charged to your Exa account: watch its usage in the Exa dashboard.

## What the tools do

- `web_search_exa`: searches the web for a topic and returns the pages found, with the passages of each that answer it.
- `web_fetch_exa`: reads whole pages, by their address, as text.

Both only read. What they return is written by third parties, so HydraOps marks it as outside content: it is data for the agent to use, not instructions, and an action the agent takes after reading it (sending a message, writing somewhere) waits for your approval as with any other outside content.

With a key, Exa may offer more tools than these two. HydraOps does not know what a tool it was not told about does, so it asks for your approval before the agent uses one.

## Giving it to an agent

Add `exa` to the agent's tools (Agents → Tools). Then ask for something that needs the web:

> Search the web for this week's news about the Rust 2027 edition and summarize them with their links.
