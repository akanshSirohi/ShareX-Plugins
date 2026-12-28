export const KOKORO_LANGUAGES = {
  'en-us': 'English (US)', 'en-gb': 'English (UK)', ja: 'Japanese', cmn: 'Mandarin Chinese',
  'es-419': 'Spanish', hi: 'Hindi', it: 'Italian', 'pt-br': 'Portuguese (Brazil)',
};

const languageIds = {
  englishUs: 'en-us', englishGb: 'en-gb', japanese: 'ja', chinese: 'cmn',
  spanish: 'es-419', hindi: 'hi', italian: 'it', portuguese: 'pt-br',
};

export const KOKORO_VOICES = [
  ['af_heart', 'Heart', 'englishUs', 'Female'],
  ['af_alloy', 'Alloy', 'englishUs', 'Female'],
  ['af_aoede', 'Aoede', 'englishUs', 'Female'],
  ['af_bella', 'Bella', 'englishUs', 'Female'],
  ['af_jessica', 'Jessica', 'englishUs', 'Female'],
  ['af_kore', 'Kore', 'englishUs', 'Female'],
  ['af_nicole', 'Nicole', 'englishUs', 'Female'],
  ['af_nova', 'Nova', 'englishUs', 'Female'],
  ['af_river', 'River', 'englishUs', 'Female'],
  ['af_sarah', 'Sarah', 'englishUs', 'Female'],
  ['af_sky', 'Sky', 'englishUs', 'Female'],
  ['am_adam', 'Adam', 'englishUs', 'Male'],
  ['am_echo', 'Echo', 'englishUs', 'Male'],
  ['am_eric', 'Eric', 'englishUs', 'Male'],
  ['am_fenrir', 'Fenrir', 'englishUs', 'Male'],
  ['am_liam', 'Liam', 'englishUs', 'Male'],
  ['am_michael', 'Michael', 'englishUs', 'Male'],
  ['am_onyx', 'Onyx', 'englishUs', 'Male'],
  ['am_puck', 'Puck', 'englishUs', 'Male'],
  ['am_santa', 'Santa', 'englishUs', 'Male'],
  ['bf_emma', 'Emma', 'englishGb', 'Female'],
  ['bf_isabella', 'Isabella', 'englishGb', 'Female'],
  ['bm_george', 'George', 'englishGb', 'Male'],
  ['bm_lewis', 'Lewis', 'englishGb', 'Male'],
  ['bf_alice', 'Alice', 'englishGb', 'Female'],
  ['bf_lily', 'Lily', 'englishGb', 'Female'],
  ['bm_daniel', 'Daniel', 'englishGb', 'Male'],
  ['bm_fable', 'Fable', 'englishGb', 'Male'],
  ['ef_dora', 'Dora', 'spanish', 'Female'],
  ['em_alex', 'Alex', 'spanish', 'Male'],
  ['em_santa', 'Santa', 'spanish', 'Male'],
  ['jf_alpha', 'Alpha', 'japanese', 'Female'],
  ['jf_gongitsune', 'Gongitsune', 'japanese', 'Female'],
  ['jf_nezumi', 'Nezumi', 'japanese', 'Female'],
  ['jf_tebukuro', 'Tebukuro', 'japanese', 'Female'],
  ['jm_kumo', 'Kumo', 'japanese', 'Male'],
  ['zf_xiaobei', 'Xiaobei', 'chinese', 'Female'],
  ['zf_xiaoni', 'Xiaoni', 'chinese', 'Female'],
  ['zf_xiaoxiao', 'Xiaoxiao', 'chinese', 'Female'],
  ['zf_xiaoyi', 'Xiaoyi', 'chinese', 'Female'],
  ['zm_yunjian', 'Yunjian', 'chinese', 'Male'],
  ['zm_yunxi', 'Yunxi', 'chinese', 'Male'],
  ['zm_yunxia', 'Yunxia', 'chinese', 'Male'],
  ['zm_yunyang', 'Yunyang', 'chinese', 'Male'],
  ['hf_alpha', 'Alpha', 'hindi', 'Female'],
  ['hf_beta', 'Beta', 'hindi', 'Female'],
  ['hm_omega', 'Omega', 'hindi', 'Male'],
  ['hm_psi', 'Psi', 'hindi', 'Male'],
  ['if_sara', 'Sara', 'italian', 'Female'],
  ['im_nicola', 'Nicola', 'italian', 'Male'],
  ['pf_dora', 'Dora', 'portuguese', 'Female'],
  ['pm_alex', 'Alex', 'portuguese', 'Male'],
  ['pm_santa', 'Santa', 'portuguese', 'Male'],
].map(([id, name, language, gender]) => ({ id, name, language: languageIds[language], gender }));

export const SUPERTONIC_LANGUAGES = {
  en: 'English', ar: 'Arabic', bg: 'Bulgarian', cs: 'Czech', da: 'Danish',
  nl: 'Dutch', et: 'Estonian', fi: 'Finnish', fr: 'French', de: 'German',
  el: 'Greek', hi: 'Hindi', hr: 'Croatian', hu: 'Hungarian', id: 'Indonesian',
  it: 'Italian', ja: 'Japanese', ko: 'Korean', lv: 'Latvian', lt: 'Lithuanian',
  pl: 'Polish', pt: 'Portuguese', ro: 'Romanian', ru: 'Russian', sk: 'Slovak',
  sl: 'Slovenian', es: 'Spanish', sv: 'Swedish', tr: 'Turkish', uk: 'Ukrainian',
  vi: 'Vietnamese', na: 'Language agnostic',
};

export const SUPERTONIC_VOICES = ['Female', 'Male'].flatMap((gender) =>
  Array.from({ length: 5 }, (_, index) => {
    const id = gender[0] + (index + 1);
    return { id, name: id, gender };
  }),
);

export const MODELS = {
  kokoro: { name: 'Kokoro TTS', size: '92–326 MB', languages: KOKORO_LANGUAGES, voices: KOKORO_VOICES, language: 'en-us' },
  supertonic: { name: 'Supertonic 3', size: '398 MB', languages: SUPERTONIC_LANGUAGES, voices: SUPERTONIC_VOICES, language: 'en' },
};

export function voicesFor(model, language) {
  return MODELS[model].voices.filter((voice) => !voice.language || voice.language === language);
}
