// The providers the in-app assistant can use (roadmap item 9, part 4): each with the user's own key (biomovies ships
// none). Two kinds: `api: 'openai'`, servers that speak the OpenAI chat completions API (with tools, streaming and
// images: main-process/assistant.js), and `api: 'anthropic'`, Anthropic's own Messages API through its SDK
// (main-process/assistantAnthropic.js). No imports: the main process and the renderer (AssistantSettings.vue) both read
// it, and node checks it (tests/unit/assistantChat.test.js).
//
// `baseURL`: where /chat/completions and /models are (the user types it for 'local' and 'other'); `keyURL`: where a key
// is made; `creditsURL`: where prepaid credit is added (the providers that bill a balance); `needsKey`: false for a server on this computer; `card`: the settings card it is under (DeepSeek and Groq
// share one, as in the mockup).

export const PROVIDERS = [
    {
        id: 'google',
        api: 'openai',
        name: 'Google AI Studio',
        note: 'Gemini; a free tier to start',
        baseURL: 'https://generativelanguage.googleapis.com/v1beta/openai',
        keyURL: 'https://aistudio.google.com/apikey',
        keyLabel: 'get a free one',
        needsKey: true
    },
    {
        id: 'anthropic',
        api: 'anthropic',
        name: 'Anthropic',
        note: 'Claude; prepaid credits',
        keyURL: 'https://console.anthropic.com/settings/keys',
        keyLabel: 'get one',
        needsKey: true
    },
    {
        id: 'openrouter',
        api: 'openai',
        name: 'OpenRouter',
        note: 'Many models, some free',
        baseURL: 'https://openrouter.ai/api/v1',
        keyURL: 'https://openrouter.ai/keys',
        creditsURL: 'https://openrouter.ai/settings/credits',
        keyLabel: 'get one',
        needsKey: true
    },
    {
        id: 'local',
        api: 'openai',
        name: 'On this computer',
        note: 'LM Studio, Ollama: no key, nothing leaves',
        baseURL: 'http://localhost:1234/v1',
        // the two usual addresses, offered in the settings
        addresses: [
            { name: 'LM Studio', baseURL: 'http://localhost:1234/v1' },
            { name: 'Ollama', baseURL: 'http://localhost:11434/v1' }
        ],
        needsKey: false,
        editableURL: true
    },
    {
        id: 'deepseek',
        api: 'openai',
        card: 'own',
        name: 'DeepSeek',
        note: 'Its own key, prepaid',
        baseURL: 'https://api.deepseek.com/v1',
        keyURL: 'https://platform.deepseek.com/api_keys',
        creditsURL: 'https://platform.deepseek.com/top_up',
        keyLabel: 'get one',
        needsKey: true
    },
    {
        id: 'groq',
        api: 'openai',
        card: 'own',
        name: 'Groq',
        note: 'Its own key; a small free tier',
        baseURL: 'https://api.groq.com/openai/v1',
        keyURL: 'https://console.groq.com/keys',
        keyLabel: 'get one',
        needsKey: true
    },
    {
        id: 'other',
        api: 'openai',
        name: 'Other',
        note: 'An address, a key and a model',
        baseURL: '',
        needsKey: false,
        editableURL: true
    }
]

// the settings' cards, in the mockup's order (two columns): one per provider, but DeepSeek and Groq together
export const CARDS = [
    { id: 'google', name: 'Google AI Studio', note: 'Gemini; a free tier to start', providers: ['google'] },
    { id: 'anthropic', name: 'Anthropic', note: 'Claude; prepaid credits', providers: ['anthropic'] },
    { id: 'openrouter', name: 'OpenRouter', note: 'Many models, some free', providers: ['openrouter'] },
    { id: 'local', name: 'On this computer', note: 'LM Studio, Ollama: no key, nothing leaves', providers: ['local'] },
    { id: 'own', name: 'DeepSeek, Groq', note: 'Their own keys', providers: ['deepseek', 'groq'] },
    { id: 'other', name: 'Other', note: 'An address, a key and a model', providers: ['other'] }
]
export const cardOf = (providerId) => CARDS.find(card => card.providers.includes(providerId)) || CARDS[0]

export const DEFAULT_PROVIDER = 'google'

export const providerById = (id) => PROVIDERS.find(provider => provider.id === id) || PROVIDERS[0]

// Models that cannot chat with tools, by their names: speech, audio, transcription, image or video generation,
// embeddings, moderation and safety classifiers, Google's question answering ("aqa") and live (audio) models
const NOT_CHAT = /(^|[-_/:.])(tts|audio|native-audio|speech|whisper|transcri\w*|orpheus|playai|embed\w*|imagen|veo|image-generation|aqa|guard|safeguard|moderation|rerank|live|lyria|robotics|computer-use)([-_/:.]|$)|-image(-preview)?$/i

// The models of a server's list (GET /models: [{ id, ... }]) a chat with tools can use: those named as such kept out,
// and where the list says what each supports (OpenRouter: `supported_parameters`), only those that take tools. Google:
// only Gemini (its Gemma models take no tools there).
export const chatModels = (provider, items) => {
    const out = []
    for(const item of items || []) {
        const id = String(item?.id || item?.name || item || '').replace(/^models\//, '')
        if(!id || NOT_CHAT.test(id)) continue
        if(Array.isArray(item?.supported_parameters) && !item.supported_parameters.includes('tools')) continue
        if(provider.id === 'google' && !/^gemini-/.test(id)) continue
        out.push(id)
    }
    return [...new Set(out)]
}

// Gemini model names by version, newest first ("gemini-3.8-flash" before "gemini-2.5-flash"); the rest by name
const versionOf = (id) => {
    const match = /^gemini-(\d+(?:\.\d+)?)/.exec(id)
    return match ? Number(match[1]) : -1
}
export const sortModels = (provider, ids) => [...ids].sort((a, b) => {
    if(provider.id === 'google') {
        const v = versionOf(b) - versionOf(a)
        if(v) return v
    }
    return a.localeCompare(b)
})

// the model to offer from a server's (filtered, sorted) list. Google: the newest plain "Flash" (old ones are closed to
// new keys), else the newest "Flash" of any kind; OpenRouter: a free one; Anthropic: Claude Opus 5.5, the current
// default; DeepSeek: its chat model; Groq: Llama 3.3 70B; else the first one
const SUGGESTED = {
    google: [/^gemini-[\d.]+-flash$/, /^gemini-[\d.]+-flash/],
    anthropic: [/^claude-opus-5-5$/, /^claude-opus/],
    openrouter: [/:free$/],
    deepseek: [/^deepseek-chat$/],
    groq: [/llama-3\.3-70b/, /70b/]
}
export const suggestedModel = (provider, models) => {
    if(!models || !models.length) return ''
    for(const pattern of SUGGESTED[provider.id] || []) {
        const found = models.find(model => pattern.test(model))
        if(found) return found
    }
    return models[0]
}

// a server's address without the trailing slash, or '' when it is not an http(s) address
export const cleanBaseURL = (url) => {
    const text = String(url || '').trim().replace(/\/+$/, '')
    return /^https?:\/\/[^\s/]+/i.test(text) ? text : ''
}
