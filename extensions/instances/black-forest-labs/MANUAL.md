# Summary

This extension connects Picteus to the external [Black Forest Labs](https://bfl.ai) [API](https://docs.bfl.ai) for FLUX image generation, editing, inpainting, and outpainting.

It declares 19 AI models covering four Picteus image generation modalities:

- **Generation and multi-reference editing**: FLUX 3.1 Image — also supporting optional masked local editing — FLUX 3 Image, FLUX 3 Image Klein, FLUX.2 [max], FLUX.2 [pro], FLUX.2 [flex], FLUX.2 [klein] 9B, FLUX.2 [klein] 4B, FLUX.1 Kontext [max], and FLUX.1 Kontext [pro];
- **Generation**: FLUX 1.1 [pro] Ultra, FLUX 1.1 [pro], and FLUX.1 [dev];
- **Inpainting**: FLUX.1 Fill [pro] and FLUX Tools Erase;
- **Outpainting**: FLUX.1 Expand [pro] and FLUX Tools Outpainting;
- **Editing**: FLUX Tools Deblur and FLUX Tools Virtual Try-On v2.

All models execute asynchronously through stateless provider task polling managed by Picteus so in-flight jobs survive extension restarts. Input images are stripped of metadata before submission. Completed outputs are downloaded immediately from Black Forest Labs' short-lived signed delivery URLs and stored in the target repository — defaulting to the source image's repository while preserving its relative directory path — with an instruction-based creation recipe, a structured UI recipe displaying the generation parameters, `jobId` and `providerJobId` identity features, an optional prompt description feature, usage telemetry — credits and USD cost —, and the extension tag.

A sidebar link to the [Black Forest Labs dashboard](https://dashboard.bfl.ai) provides direct access to account management and credit balances.

# Prerequisites

- A [Black Forest Labs](https://bfl.ai) account with API credits available on the [Black Forest Labs dashboard](https://dashboard.bfl.ai);
- A valid API key configured in the extension settings;
- Network connectivity to reach the selected Black Forest Labs API endpoint (`api.bfl.ai`, `api.eu.bfl.ai`, or `api.us.bfl.ai`).

# Settings

- **API key** (`apiKey`): secret key sent via the `x-key` header to authenticate all Black Forest Labs API requests — on health assessment, the extension checks `/v1/credits` to verify credentials and display the current credit balance;
- **API endpoint** (`endpoint`): selects the regional cluster host (`global` for `https://api.bfl.ai`, `eu` for `https://api.eu.bfl.ai`, or `us` for `https://api.us.bfl.ai`) used for task submission and credit checks — status polling always follows the regional `polling_url` returned by the provider.
