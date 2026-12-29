# Meshy

3D models for the agents through [Meshy](https://www.meshy.ai): from a text or from a picture of yours, the agent asks Meshy for the model, waits for it and leaves the file in the chat.

- Server: Meshy's own, reached at `https://mcp.meshy.ai/mcp`. Nothing is installed or started on your computer.
- Needs HydraOps 0.1.149 or newer.

## Signing in

There is no key to type. In **Add-ons → MCP servers → Meshy**, press **Sign in**: Meshy's page opens in your browser, you sign in with your Meshy account and allow HydraOps, and the card says the session is open. The session is kept in HydraOps's encrypted key store; the agents do not see it, and it is used only on the way to `mcp.meshy.ai`.

Generating spends the credits of your Meshy account. The agent says what it is about to ask for before each paid step, and the step waits for your approval.

## What the agent does with a picture

You attach a picture and ask for a model. The agent asks Meshy for a place to upload it, sends the file there, asks for the model, waits and saves the file in the format you said. The model ends under its reply, where the 3D viewer opens it; Meshy's own links expire, the saved file does not.

Your picture leaves your computer only towards Meshy's storage (`meshy-assets.s3.us-west-2.amazonaws.com/uploads/`), only to an address Meshy itself gave in this task, and only after you approve that step.

## What the tools do

These only read your account and its tasks: `get_account`, `get_balance`, `get_task`, `list_tasks`, `list_animations`.

These spend credits, change something in your account or prepare a file transfer, so each call waits for your approval: `animate_model`, `check_rigging`, `create_upload`, `download_model`, `image_to_3d`, `image_to_image`, `image_to_relief`, `multi_image_to_3d`, `remesh_model`, `resize_model`, `rig_model`, `text_to_3d_preview`, `text_to_3d_refine`, `text_to_image`, `text_to_motion`, `texture_model`, `video_to_motion`.

What the tools return comes from Meshy, so HydraOps marks it as outside content: it is data for the agent to use, not instructions.

Meshy may offer other tools than these. HydraOps does not know what a tool it was not told about does, so it asks for your approval before the agent uses one.

## Giving it to an agent

Add `meshy` to the agent's tools (Agents → Tools). The tool that sends your picture and saves the model, `connection_file`, comes with the connection. Then attach a picture and ask:

> Make a 3D model of this picture with Meshy and leave it here in glb. Use the cheapest option, without textures.
