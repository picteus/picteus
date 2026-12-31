# Summary

This extension connects Picteus to the external [Google Gemini API](https://ai.google.dev/gemini-api/docs) to generate and edit images, compute image captions, and evaluate eligible tags. It queries the API dynamically to discover available vision-capable and image-generation models — exposing Gemini image models for text-to-image generation and reference-guided editing, and vision models for captioning and tagging.

For image generation and editing, reference images are converted to PNG, resized to fit within 1024 pixels on their longest edge, and stripped of metadata before being sent to the [Google Gemini API](https://ai.google.dev/gemini-api/docs). Generated images are stored in the target repository — defaulting to the extension's repository — with an instruction-based creation recipe, a structured UI recipe displaying the generation parameters, embedded generation provenance in application metadata, their `jobId` identity feature, and the extension tag.

For captions and eligible tags, images are converted to JPEG and resized to fit within 1024 pixels on their longest edge before upload; generated captions are stored under the model identifier and matching tags are assigned to the image. The extension also listens to image creation and update events to tag images whose metadata indicates Google AI or Picasa origin.

A sidebar link to [Google Gemini](https://gemini.google.com) provides direct access to the web interface, and a companion [Google Chrome](https://www.google.com/chrome/) extension is packaged and installed on startup.

# Prerequisites

- A [Google AI Studio](https://aistudio.google.com/) account with access to the Gemini API.
- A valid Gemini API key configured in the extension settings.
- Network connectivity to reach the Google Gemini API endpoints.

# Settings

- **Google Gemini API Key** (`apiKey`): secret key from [Google AI Studio](https://aistudio.google.com/api-keys) used to authenticate all model discovery, image generation, image editing, caption, and eligible-tag requests — updating the key refreshes declared models, and clearing it disables API-backed operations.
- **Maximum tokens** (`maximumTokens`): upper output token limit applied to caption and eligible-tag responses — does not limit image generation, and lower values may truncate long responses.
