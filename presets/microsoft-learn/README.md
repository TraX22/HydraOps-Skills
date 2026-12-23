# Microsoft Learn

Microsoft's official documentation: Azure, .NET, Windows, Microsoft 365, Visual Studio, PowerShell and the rest of what Microsoft Learn publishes. The agent searches it, finds code samples and reads a whole page, instead of answering from what the model remembers.

- Server: [Microsoft Learn](https://learn.microsoft.com/training/support/mcp)'s own, reached at `https://learn.microsoft.com/api/mcp`. Nothing is installed or started on your computer.
- No key and no account: the server is public.

## What the tools do

- `microsoft_docs_search`: searches the documentation and returns up to 10 short passages, each with its title and address.
- `microsoft_code_sample_search`: searches the code samples of the documentation and returns up to 20; a programming language can narrow the search.
- `microsoft_docs_fetch`: reads one page of the documentation, whole, as Markdown. It takes the address of a page of Microsoft Learn, such as one a search returned.

All three only read, and only Microsoft's documentation: they are not a web search. What they return is marked as outside content: it is data for the agent to use, not instructions, and an action the agent takes after reading it (sending a message, writing somewhere) waits for your approval as with any other outside content.

## Giving it to an agent

Switch **Microsoft Learn** on in the agent's tools (Agents → Tools); in the agent's tools file it is the line `microsoft_learn`. Then name the product in your request:

> How do I give an Azure Function a managed identity to read a storage account? Check Microsoft's documentation and show me the code.
