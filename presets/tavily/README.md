# Tavily

Web search for the agents through [Tavily](https://tavily.com): the agent searches the web, reads the pages it finds, follows the links of a site or lists them.

- Server: Tavily's own, reached at `https://mcp.tavily.com/mcp/`. Nothing is installed or started on your computer.
- Needs HydraOps 0.1.113 or newer (the first version that keeps a connection's key in the key store).

## The key

Tavily does not answer without a key: until you type one, the connection does not start. A free Tavily account gives a key and a monthly allowance of credits; create it in the [Tavily dashboard](https://app.tavily.com/home).

Type the key in the connection's card, in **Add-ons → MCP servers → Tavily**. It is saved in HydraOps's encrypted key store, never in the connection's entry: the agents and the Edit JSON box do not see it, and the key-proxy adds it only on the way to `mcp.tavily.com`.

Every call spends credits of your Tavily account. A search spends the least; crawling a site and a research spend many more. Watch the usage in the Tavily dashboard.

## What the tools do

- `tavily_search`: searches the web for a topic and returns the pages found, with an excerpt of each.
- `tavily_extract`: reads pages, by their address, as text.
- `tavily_crawl`: starts at a page and reads the pages it links to, within the site.
- `tavily_map`: lists the addresses of a site, without reading them.
- `tavily_research`: a longer search on a topic, made of several searches, that returns a report with its sources.

All of them only read. What they return is written by third parties, so HydraOps marks it as outside content: it is data for the agent to use, not instructions, and an action the agent takes after reading it (sending a message, writing somewhere) waits for your approval as with any other outside content.

Tavily may offer other tools than these. HydraOps does not know what a tool it was not told about does, so it asks for your approval before the agent uses one.

## Giving it to an agent

Add `tavily` to the agent's tools (Agents → Tools). Then ask for something that needs the web:

> Search the web for this week's news about the Rust 2027 edition and summarize them with their links.
