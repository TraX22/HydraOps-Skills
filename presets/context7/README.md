# Context7

Up-to-date documentation and code examples of libraries and frameworks. The agent looks a library up and reads the documentation of the version you use, instead of answering from what the model remembers of it.

- Server: [Context7](https://github.com/upstash/context7)'s own, reached at `https://mcp.context7.com/mcp`. Nothing is installed or started on your computer.
- Needs HydraOps 0.1.113 or newer (the first version that keeps a connection's key in the key store).

## The key

Context7 works without a key, with lower rate limits. A free key raises them: create one in the [Context7 dashboard](https://context7.com/dashboard?tab=settings).

To use a key, type it in the connection's card, in **Add-ons → MCP servers → Context7**. It is saved in HydraOps's encrypted key store, never in the connection's entry: the agents and the Edit JSON box do not see it, and the key-proxy adds it only on the way to `mcp.context7.com`. Without a key the request goes out with none.

## What the tools do

- `resolve-library-id`: finds a library by its name and returns Context7's id for it, with the versions it has.
- `query-docs`: asks the documentation of one library a question and returns the passages and code examples that answer it.

Both only read. What they return is documentation written by third parties, so HydraOps marks it as outside content: it is data for the agent to use, not instructions, and an action the agent takes after reading it (sending a message, writing somewhere) waits for your approval as with any other outside content.

## Giving it to an agent

Add `context7` to the agent's tools (Agents → Tools). Then name the library in your request, and the version when it matters:

> How do I add a route guard in Angular 20? Check the documentation.
