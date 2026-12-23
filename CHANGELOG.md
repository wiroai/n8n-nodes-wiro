# Changelog

## 1.1.1 (2026-12-23)

- **The node runs again on n8n versions before 2.32.0.** With 1.1.0 every run there stopped with "Could not resolve parameter dependencies", with an API key too. The note about sign-in on self-hosted n8n used a display option that those versions do not know.
- `costUsd` is what the wallet paid, with any discount taken off. It used to be the list price: a `wiro/minimax-h3-turbo` run that charged $0.06 showed 0.15. A free run shows 0.
- Wiro writes the charge a moment after a run ends, so **Model > Run**, **Task > Wait** and **Task > Get** can take a second or two longer on a task that has just completed, when its model has a discount for your account. If the charge is still not known after five more reads, `costUsd` is the list price.
- **Task > Get** shows 0 for a failed or cancelled task, which costs nothing. It showed the list price.
- A task that is still queued or running has no `costUsd`. It showed 0.

## 1.1.0 (2026-12-19)

- **Sign in with Wiro on n8n Cloud and in n8n at localhost.** The node takes a second credential, **Wiro AI OAuth2 API**: in the credential window, pick **OAuth2** instead of **API Key** and click **Connect**. It signs in to Wiro AI's own REST API (`https://api.wiro.ai/v1/Apps/OAuth`) with PKCE: the person signs in on wiro.ai, picks a project and how long it stays connected, and copies no key. The node calls the same four endpoints either way. API Key stays the default, so saved workflows keep their key. Self-hosted n8n at any other address keeps the API key, and the node and the credential say so there.
- Built and linted with `@n8n/node-cli` 1.6.5.

## 1.0.7 (2026-12-17)

- "Wait for Completion" and "Max Wait Time (Minutes)" are marked as required, as n8n's community node linter asks for fields outside an options collection. Both keep their place and their defaults (on, 20 minutes), so saved workflows run as before.

## 1.0.6 (2026-12-12)

- README and the `wiro-n8n` skill: the prompt-to-image example writes its prompt with `openai/gpt-6-1-terra`. It used `openai/gpt-5-mini`, which OpenAI shut down on 2026-12-11. The node itself is the same as in 1.0.5.

## 1.0.5 (2026-12-05)

- A run with an empty file input shows "This model needs a file" again, now with the name of the input. Since its release of 2026-12-05, Wiro AI answers it as `Request files [<input>] required`, which the node did not recognize, so the raw text showed instead. The old answer is still read.
- `npm test` also runs the node's request code against both answers.

## 1.0.4 (2026-11-28)

- The node reads the file limit of a file input from `maxinputlength`, its name in the Wiro AI catalog after the catalog's rename, so inputs that take several files keep "(Comma-Separated)" in their name. The old, misspelled name is no longer read. Needs the Wiro AI release that renames the field.
- `npm run lint` also runs `npm test`, a check that the old name does not come back.

## 1.0.3 (2026-11-18)

- README: the node is verified by n8n, with a link to its page at https://n8n.io/integrations/wiro-ai/ and how to install it from the nodes panel. The node itself is the same as in 1.0.2.

## 1.0.2 (2026-11-12)

- Model inputs show English text only. Options that the catalog names in another script get their English names, for example the Chinese dialects of OmniVoice. Labels, default values and model descriptions in another language are left out.
- New icon: the Wiro AI mark on its light plate, in both the light and the dark theme.

## 1.0.1 (2026-11-12)

- Published from GitHub Actions with an npm provenance statement. The node itself is the same as in 1.0.0.

## 1.0.0 (2026-11-12)

### New
- **Wiro AI** node with two resources:
  - **Model > Run** runs any of the 1,000+ models on Wiro. Pick the model from a searchable list, by its wiro.ai link or as `owner/model`; its inputs load into the node with their defaults. The node waits for the task and returns the output file links, or the reply of a text model.
  - **Task > Get** and **Task > Wait** read a task by its ID, so a long run can finish in a later step.
- **Wiro AI API** credential: the project API key, plus the API secret for a project that uses signature authentication.
- Works as a tool for the n8n AI Agent.
