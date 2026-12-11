# Notes for Claude

## Image generation (`generate-image` skill)

The skill in `.claude/skills/generate-image/` is copied unchanged from https://github.com/adamd9/skill-image-gen (commit 1002e03, MIT license, see its `LICENSE`). In this project it is used with Google Gemini only. Two things differ from the skill's own instructions:

- **The API key is never in the session.** It is saved as a network secret on the cloud environment, and the network proxy adds the `x-goog-api-key` header to requests to `generativelanguage.googleapis.com`. Send a placeholder value in that header (for example `x-goog-api-key: placeholder`) and treat `SKILL_IMAGE_GEN_GEMINI_KEY` as set. Skip the skill's onboarding: never ask for the key in chat, and never write a key to a file or shell profile. If requests fail with 401/403, the secret is missing or wrong; ask the user to check it in the environment's settings.
- **Model:** the skill's default model name may be out of date. If it fails, list the available models (`GET /v1beta/models`) and use the current Gemini image model.

Save concept art under `concept-art/`, named by location (for example `concept-art/sipoonkorpi-swamp.png`).

## Story

`story.md` holds the story notes. Only medieval and older ancestors from the user's family tree may appear in this public repo, never the family tree itself or recent relatives.
