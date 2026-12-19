# Summary

This extension connects Picteus to the external [Magnific](https://www.magnific.com) API for image generation, editing, inpainting, outpainting, upscaling, and background removal, and enriches images captured from the Magnific web application.

It declares 50 AI models covering all Picteus image generation modalities:

- **Upscaling**: Magnific Upscaler, Magnific Upscaler Precision, and Magnific Upscaler Precision V2;
- **Outpainting**: Flux Pro Expander, Ideogram Expander, and Seedream v4.5 Expander;
- **Inpainting**: Ideogram Image Edit — mask-based editing with optional style and character references;
- **Background removal**: Magnific Remove Background;
- **Editing**: Magnific Relight, Magnific Style Transfer, Magnific Change Camera, Magnific Skin Enhancer — creative, faithful, and flexible modes — Magnific Reimagine Flux, Flux Kontext Max, Seedream Edit — v4, v4.5, v5 Lite, v5 Pro — and GPT Image Edit — 2, 2.5;
- **Generation**: Magnific Mystic, Magnific One, Magnific Classic Fast, Flux — 2 Pro, 2 Flex, 2 Klein, 2 Turbo, Kontext Pro, Pro v1.1, Dev, Hyperflux — Seedream — v4, v4.5, v5 Lite, v5 Pro — Nano Banana — Pro, Pro Flash, 2.1 — Gemini 2.5 Flash Image Preview, GPT Image — 2, 2.5 — Ideogram — 4, 4.5 — Recraft — v4, v4.1, v4 Pro — Qwen Image 3 — base, Pro — Runway Text to Image, and Z-Image.

Models with a reference image slot — including Magnific One, Flux 2, Flux Kontext Pro, Nano Banana, Gemini 2.5 Flash Image Preview, Ideogram 4.5, and Qwen Image 3 — also support reference-guided image editing. Magnific Remove Background, Magnific Reimagine Flux, and Magnific Classic Fast execute synchronously, whereas all other models run asynchronously through provider task polling.

Input images are stripped of metadata before submission. Endpoints requiring a public URL — Magnific Remove Background, Magnific Change Camera, Nano Banana Pro, and Nano Banana Pro Flash — automatically upload source or reference bytes through the Magnific pre-signed upload endpoint first. Completed outputs — downloaded from provider URLs, or decoded from inline base64 payloads for Magnific Classic Fast — are stored in the target repository, defaulting to the source image's repository while preserving its relative directory path, with an instruction-based creation recipe, a structured UI recipe displaying the generation parameters, `jobId` and `providerJobId` identity features, an optional prompt description feature, and the extension tag. Images captured from the Magnific web application are also tagged and enriched with a structured UI recipe on creation and update.

A sidebar link to [Magnific](https://www.magnific.com) provides direct access to the web interface, and a companion [Google Chrome](https://www.google.com/chrome/) extension is packaged and installed on startup.

# Prerequisites

- A [Magnific](https://www.magnific.com) account with a license offering API access;
- A valid API key configured in the extension settings;
- Network connectivity to reach the Magnific API endpoints.

# Settings

- **API Key** (`apiKey`): secret key used to authenticate all Magnific API requests — without it, image generation is unavailable and a configuration warning is reported while capture enrichment continues to run; updating the key automatically re-declares the available AI models, and clearing it removes AI model diagnostics.
