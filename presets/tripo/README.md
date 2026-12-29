# Tripo

3D models for the agents through [Tripo](https://www.tripo3d.ai): from a text or from a picture of yours, the agent asks Tripo for the model, waits for it and leaves the file in the chat.

- Server: Tripo's own, reached at `https://msapi.tripo3d.ai/mcp`. Nothing is installed or started on your computer.
- Needs HydraOps 0.1.149 or newer.

## Signing in

There is no key to type. In **Add-ons → MCP servers → Tripo**, press **Sign in**: Tripo's page opens in your browser, you sign in with your Tripo account and allow HydraOps, and the card says the session is open. The session is kept in HydraOps's encrypted key store; the agents do not see it, and it is used only on the way to `msapi.tripo3d.ai`.

Generating spends the credits of your Tripo account. The agent says what it is about to ask for before each paid step, and the step waits for your approval.

Tripo's free plan makes models but does not export them: the file reaches the chat only with a paid plan.

## What the agent does with a picture

You attach a picture and ask for a model. The agent asks Tripo for a place to upload it, sends the file there, asks for the model, waits, exports it in the format you said and saves the exported file. The model ends under its reply, where the 3D viewer opens it; Tripo's own links expire, the saved file does not.

Your picture leaves your computer only towards Tripo's storage (`tripo-data.s3.us-west-2.amazonaws.com/creation/`), only to an address Tripo itself gave in this task, and only after you approve that step.

## What the tools do

These only read your account and its tasks: `tripo_get_image_asset`, `tripo_get_image_task`, `tripo_get_image_task_by_idempotency_key`, `tripo_get_model_asset`, `tripo_get_model_export`, `tripo_get_model_task`, `tripo_get_model_task_by_idempotency_key`, `tripo_get_model_task_progress`, `tripo_get_motion_asset`, `tripo_list_active_model_tasks`, `tripo_list_image_assets`, `tripo_list_model_assets`, `tripo_list_model_exports`, `tripo_list_model_tasks`, `tripo_list_motion_assets`, `tripo_list_motion_presets`.

These spend credits, change something in your account or prepare a file transfer, so each call waits for your approval: `tripo_cancel_model_task`, `tripo_complete_model`, `tripo_copy_model`, `tripo_create_image_upload_grant`, `tripo_create_model_upload_grant`, `tripo_export_model`, `tripo_generate_multiview_images`, `tripo_generate_pbr`, `tripo_image_to_model`, `tripo_import_model`, `tripo_multiview_to_model`, `tripo_remesh_model`, `tripo_retarget_model`, `tripo_rig_model`, `tripo_segment_model`, `tripo_smart_low_poly_model`, `tripo_split_image`, `tripo_text_to_model`, `tripo_text_to_motion`, `tripo_texture_model`, `tripo_texture_upscale`, `tripo_upload_image`, `tripo_upscale_image`, `tripo_uv_unwrap`.

What the tools return comes from Tripo, so HydraOps marks it as outside content: it is data for the agent to use, not instructions.

Tripo may offer other tools than these. HydraOps does not know what a tool it was not told about does, so it asks for your approval before the agent uses one.

## Giving it to an agent

Add `tripo` to the agent's tools (Agents → Tools). The tool that sends your picture and saves the model, `connection_file`, comes with the connection. Then attach a picture and ask:

> Make a 3D model of this picture with Tripo and leave it here in glb. Use the cheapest option, without textures.
