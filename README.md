# PromptForge 3D

**Describe a character, or upload a photo, and get an animated 3D character you can export.**

Building a 3D character in Blender or Maya takes hours of modelling, rigging and animating. PromptForge 3D skips all of that: you type *"a short grumpy robot chef with a big moustache and a red apron"* and a rigged, animated character appears. You can then tweak it by chatting ("give him a cape"), with sliders, or by uploading a photo, and export a `.glb` file that opens in Blender, Unity, Unreal or on any website.

![The app: a purple cat wizard dancing](docs/app.jpg)

| Robot chef | Knight | Pirate |
|---|---|---|
| ![Robot chef](docs/robot.jpg) | ![Knight](docs/knight.jpg) | ![Pirate](docs/pirate.jpg) |

## Features

- **Describe it:** plain English in, character out. Claude reads the description and designs the character.
- **Photo to character:** upload a selfie, a pet, a toy or a drawing and get a stylised 3D version.
- **Change it by chatting:** "make the hat taller", "give her wings", "turn him into a robot".
- **Tweak panel:** sliders for proportions, colour pickers, and dropdowns for every part.
- **Six animations:** idle, wave, walk, dance, jump and talk. They work on every character, because every character shares the same skeleton.
- **Export:** a `.glb` with the animations included, a PNG picture, or a 6-second turntable video.
- **HD mode (optional):** sends the same description or photo to [Meshy](https://www.meshy.ai) for a realistic, textured model, which you can view next to the stylised one.
- **Demo mode:** with no API keys at all, a built-in keyword parser still turns descriptions into characters, so anyone can try it.

## Quick start

You need Node.js 20 or newer.

```bash
git clone https://github.com/HemashreeVI/promptforge-3d.git
```

```bash
cd promptforge-3d && npm install
```

```bash
cp .env.example .env
```

Add your `ANTHROPIC_API_KEY` to `.env` (and `MESHY_API_KEY` if you want HD mode), then:

```bash
npm run dev
```

Open http://localhost:5173. Without keys it starts in demo mode, which the badge in the top-left corner shows.

For production, run `npm run build` and then `npm start`.

## How it works

```
 description / photo / "make the hat taller"
                │
                ▼
   Claude (structured output) ──► character recipe (JSON)
                                        │
                                        ▼
                           builder.js: Three.js parts on a shared rig
                                        │
                     ┌──────────────────┼──────────────────┐
                     ▼                  ▼                  ▼
             animations.js        tweak panel        GLB / PNG / video export
```

1. **The recipe.** Claude doesn't draw meshes. It fills in a *character recipe*: body type, proportions, face, hair, clothes, colours, accessories and a signature move. The recipe's JSON schema (`shared/recipe.js`) is passed to Claude as a [structured output](https://platform.claude.com/docs/en/build-with-claude/structured-outputs), so every reply is guaranteed to fit what the builder can make. Values are clamped again in the browser, so a bad value can never break the model.
2. **The builder** (`src/character/builder.js`) turns the recipe into a Three.js model from simple shapes. Everything hangs off one rig of named joints (`Hips`, `Spine`, `Chest`, `Neck`, `Head`, `ShoulderL/R`, `ElbowL/R`, `LegL/R`, `KneeL/R`). Face parts are placed on the actual head surface, whatever its shape.
3. **Animations** (`src/character/animations.js`) are written as functions of time that rotate the joints. They're sampled into normal `AnimationClip`s, so they cross-fade smoothly and are saved into the exported `.glb`.
4. **Photos** are shrunk in the browser to at most 1024 px, then sent to Claude together with the same schema.
5. **The server** (`server/`) is a small Express app that keeps the API keys off the browser. It calls Claude through the official Anthropic SDK, with server-side fallbacks turned on so a declined request is retried on another model. It also runs the Meshy text-to-3D and image-to-3D jobs.

## Project layout

```
shared/recipe.js            recipe schema, defaults, clamping (used by server and browser)
server/index.js             Express API + Vite dev server
server/claude.js            description / photo / change → recipe
server/meshy.js             HD mode (Meshy text-to-3D and image-to-3D)
src/character/builder.js    recipe → Three.js model on the shared rig
src/character/animations.js idle, wave, walk, dance, jump, talk
src/demo/parser.js          keyword parser + photo colour sampling for demo mode
src/viewer.js               scene, lights, spawn effect, exports
src/main.js                 UI
tests/                      builds every option in Node to catch crashes
```

## Settings

| Variable | Default | What it does |
|---|---|---|
| `ANTHROPIC_API_KEY` | none | Turns on Claude for descriptions, photos and changes |
| `MESHY_API_KEY` | none | Turns on HD mode |
| `CLAUDE_MODEL` | `claude-opus-5-5` | Model used to design characters |
| `CLAUDE_EFFORT` | `low` | How long Claude thinks per design (`low` is fast; raise it for more considered designs) |
| `PORT` | `5173` | Server port |

## Ideas for next steps

- More parts: tails and wings with their own animation, more hairstyles, patterns on clothes
- Voice input ("hey, make him taller")
- Share links that store the recipe in the URL
- Lip-synced talking from typed text

## License

MIT
