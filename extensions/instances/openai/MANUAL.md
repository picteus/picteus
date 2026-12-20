# Summary

This extension connects Picteus to the external [OpenAI API](https://developers.openai.com/api/docs/) to generate, edit, and inpaint images with GPT Image models, and to compute image captions and eligible tags with vision-capable models. It queries the API dynamically to discover available GPT Image and active vision models, excluding models whose shutdown date has passed.

For image generation, editing, and inpainting, reference images and optional transparent PNG masks are converted to PNG and stripped of metadata before being sent to the [OpenAI API](https://developers.openai.com/api/docs/). Output compression is forwarded only for lossy formats — JPEG and WebP — and transparent backgrounds require PNG or WebP output. Each generated image is stored in the target repository — defaulting to the extension's repository — with an instruction-based creation recipe, a structured UI recipe displaying the generation parameters, its `jobId` identity feature, and the extension tag.

For captions and eligible tags, images are converted to JPEG and resized to fit within 1024 pixels on their longest edge before upload; generated captions are stored under the model identifier and matching tags are assigned to the image.

# Prerequisites

- An [OpenAI Platform](https://platform.openai.com/) account with API access to the desired vision or GPT Image models.
- A valid [OpenAI API key](https://platform.openai.com/api-keys) configured in the extension settings.
- Network connectivity to reach the OpenAI API endpoints.

# Settings

- **OpenAI API Key** (`apiKey`): secret key from [OpenAI Platform](https://platform.openai.com/api-keys) — starting with `sk-` — used to authenticate all model discovery, image generation, editing, inpainting, caption, and eligible-tag requests — updating the key refreshes declared models, and clearing it disables API-backed operations.
- **Maximum tokens** (`maximumTokens`): upper output token limit applied to caption and eligible-tag responses — does not limit image generation, and lower values may truncate long responses.
