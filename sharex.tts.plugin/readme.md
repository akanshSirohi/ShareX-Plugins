# ShareX Text to Speech

Generate speech in your browser with **Kokoro TTS** or **Supertonic 3**. Choose a language, voice, and speed. Kokoro TTS is selected by default. Supertonic offers a quality control for inference steps. Both models run in a Web Worker so the editor stays responsive, and the player can start as soon as the first audio segment is ready.

## Use the plugin

1. Start sharing in ShareX. Open the plugin and grant its plugin storage permission if prompted.
2. Enter text and choose a model, language, and voice. Click **Generate speech** or press **Ctrl+Enter** (**⌘+Enter** on macOS).
3. Click **Play audio** when audio appears. After generation ends, select **WAV** or **MP3** and click **Download**.

The plugin checks the browser cache first, then ShareX storage if connected. Missing model assets download directly from Hugging Face and become available to the speech engine immediately. The plugin saves them to the browser cache and uploads them to ShareX in the background when connected. Kokoro uses FP32 (326 MB) when a WebGPU adapter is available. On WASM it selects FP32 at 8 GB or more of reported memory, mixed precision (177 MB) at 4 GB, and 8-bit (92 MB) on smaller devices or when the browser does not report memory. If a session fails to initialize, Kokoro tries the next eligible profile. Supertonic 3 uses about 398 MB. Voice downloads are separate. Each model asset is saved as one file. Complete caches from the previous split-file format migrate in the background when first used. Voice files download when first selected for generation. Text and generated audio stay in the browser unless you export the audio.

Kokoro keeps punctuation inside the speech input and splits phonemes at sentence or clause boundaries when its model context window fills. It uses word boundaries for passages without suitable punctuation. Use a marker such as [0.5s] to insert an explicit pause. Supertonic keeps short scripts in one pass. Longer scripts split automatically at paragraphs and sentence boundaries, with a 300-character limit (120 for Japanese and Korean). Long sentences fall back to word boundaries. Playback can start after the first passage, with a 300 ms pause between passages. Speed changes are applied after synthesis. The plugin accepts predicted audio durations up to two minutes for a Supertonic pass.

### Kokoro advanced settings

Enable **Use custom settings** to choose WebGPU or WASM and select model weights. **WebGPU** requires a compatible adapter. **WASM** uses multiple threads when the browser and host allow them. Manually selected weights are used across backend choices.

## Screenshots

![Desktop speech studio with script, voice controls, and audio output](sharex_store_gallery/speech-studio.png)

![Mobile speech studio with expanded Kokoro backend and model weight settings](sharex_store_gallery/mobile-model-settings.png)

## Credits

- [Kokoro Web](https://github.com/eduardolat/kokoro-web) and [Kokoro ONNX weights](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX)
- [Supertonic](https://github.com/supertone-inc/supertonic) and [Supertonic 3 weights](https://huggingface.co/supertone-oss-archive/supertonic-3)
- [ONNX Runtime Web](https://github.com/microsoft/onnxruntime), [eSpeak NG WASM](https://github.com/ianmarmour/espeak-ng.js/tree/eec88dbcc1482b1a03a76cf9d2025a0acde8982e), [SoundTouchJS](https://github.com/cutterbl/SoundTouchJS), and [lamejs](https://github.com/shijinyu/lamejs)
