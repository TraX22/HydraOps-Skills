# Crawl4AI

A browser of their own for the agents to read the web with. [Crawl4AI](https://docs.crawl4ai.com/)
opens a page in a real browser, waits for it to load, and gives back clean Markdown, the page's
HTML, a screenshot or a PDF. It reads pages that `fetch_url` gets empty because they are built
with JavaScript.

Once the service is installed, HydraOps adds it to your connections as **Crawl4AI**. No agent
has it until you give it to one, in **Agents**, like any other connection. It needs HydraOps
0.1.127 or later; an earlier version refuses the recipe and installs nothing.

## Its tools

| Tool | What it does | Class |
|---|---|---|
| `md` | A page as Markdown | reads outside content |
| `html` | A page's HTML, cleaned | reads outside content |
| `screenshot` | A page as a PNG image | reads outside content |
| `pdf` | A page as a PDF | reads outside content |
| `crawl` | Several pages in one call | reads outside content |
| `execute_js` | Runs JavaScript on a page and returns the result | reads and acts |
| `ask` | Searches Crawl4AI's own documentation | neutral |

`execute_js` can click and fill in a page, so it is classed as a tool that acts. The pages are
opened in the service's own browser, which has none of your sessions or cookies.

## What is installed

- **Image**: `unclecode/crawl4ai`, the project's own image on Docker Hub, version 0.9.6, pinned
  by its digest. Source: <https://github.com/unclecode/crawl4ai>, Apache-2.0. HydraOps runs
  the image as it is published and changes nothing in it. It is about 2.3 GB.
- **User**: `999:999`, the `appuser` of the image. Not root.
- **Port**: 11235 inside the container, opened on `127.0.0.1` only, on a port HydraOps picks.
- **Its key**: Crawl4AI answers on a network only when it has a key. HydraOps generates one
  when the service is installed, gives it to the container and keeps it in the encrypted key
  store for the connection. You never type it and the agents never see it. It is a password
  between HydraOps and the service: there is no account and nothing to pay.
- **Limits**: up to 4 GB of memory and 2 CPUs. A browser needs them.
- **Data**: none kept. Removing the service leaves nothing behind.

## Less protection than the default, and why

The recipe sets `writableRoot`: the container may write to its own system. The image keeps its
browser profile, its jobs and its server's working files in folders of its own user, and does
not start on a read-only system. Everything else is the default: no privileges, no access to
your files, a network that reaches neither this computer nor your local network.

## Why it goes out to the web

Reading pages is its job. It goes out only through HydraOps' web filter (public sites, ports 80
and 443). Asked for an address of this computer or of the local network, it refuses.

## What is not set up

Crawl4AI can also extract data from a page with a language model of its own. That needs a
provider's key inside the container, which this recipe does not give it. The agents do that
part themselves, with the model you chose for them, from the Markdown the tools return.
