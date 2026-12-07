# Summary

This extension computes local vector embeddings for images and text queries in Picteus using [PyTorch](https://pytorch.org/), [Hugging Face Transformers](https://huggingface.co/docs/transformers), and [OpenAI CLIP](https://github.com/openai/CLIP). It exposes the `image.embeddings` and `text.embeddings` capabilities so Picteus can index image collections for image-to-image visual similarity search and text-to-image semantic search.

All inference runs locally on your machine — no images or search queries are sent to external APIs.

## Available AI models

Each declared AI model produces embeddings in its own vector space, so multiple models can be used side by side on the same images without interfering with one another:

| Model | Technical id | Modalities | Vector dimensions | Approximate download | Best suited for |
|---|---|---|---|---|---|
| **[CLIP](https://github.com/openai/CLIP)** — `ViT-B/32` | `clip` | Image and text | 512 | ~338 MB | Lightweight English text-to-image search and general semantic similarity with fast CPU execution |
| **[DINO v2](https://huggingface.co/facebook/dinov2-base)** — `facebook/dinov2-base` | `dino` | Image only | 768 | ~330 MB | Pure visual similarity — finding images that share composition, texture, objects, or visual structure without relying on text |
| **[SigLIP 2](https://huggingface.co/google/siglip2-base-patch16-256)** — `google/siglip2-base-patch16-256` | `siglip2` | Image and text | 768 | ~1.45 GB | Higher-accuracy semantic retrieval and multilingual text-to-image search across 100+ languages |

- **CLIP** is a compact, English-focused dual encoder from [OpenAI](https://github.com/openai/CLIP) suited for fast indexing on CPU or memory-constrained machines;
- **DINO v2** is a self-supervised vision model from [Meta](https://github.com/facebookresearch/dinov2) that captures fine visual details and layout; it does not support text queries;
- **SigLIP 2** is a multilingual vision-language model from [Google](https://huggingface.co/google/siglip2-base-patch16-256) that supports queries up to 64 tokens across 100+ languages and outputs L2-normalized vectors.

## How it works

- **Image indexing**: for each requested image, the extension fetches a `256×256` PNG copy from Picteus — with metadata stripped —, computes embeddings locally for the requested models, and saves the vectors in Picteus;
- **Text search**: when searching images from a text query, Picteus sends the query and the chosen model identifier — `clip` or `siglip2` — to the extension, which encodes the text into the matching vector space;
- **Lazy model loading**: models are downloaded and loaded into memory only on first use, keeping extension startup lightweight and avoiding unnecessary downloads for unused models;
- **Hardware acceleration**: inference automatically selects an NVIDIA CUDA GPU or Apple Silicon MPS device when available, and falls back to the CPU otherwise.

# Prerequisites

This extension runs standalone inside Picteus and requires no API keys, accounts, or external services.

- **Internet access on first use**: required once per model to download its tensor files from [OpenAI](https://github.com/openai/CLIP) or [Hugging Face](https://huggingface.co/) into the local cache directory; once cached, the extension runs offline;
- **Disk space and memory**: allow roughly 330 MB to 1.45 GB of disk space per model — about 2.1 GB if all three models are downloaded — and sufficient RAM or VRAM to hold the active models in memory;
- **Optional GPU acceleration**: a CUDA-compatible NVIDIA GPU or an Apple Silicon Mac speeds up indexing, though CPU execution is supported out of the box.
