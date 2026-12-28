"""Curated text models. OpenRouter also accepts a custom model ID."""

DEFAULT_OPENROUTER_PROFILE = "openrouter/deepseek-v4.1-flash"
DEFAULT_GEMINI_PROFILE = "gemini-3.1-flash-lite"
DEFAULT_PROFILE = DEFAULT_OPENROUTER_PROFILE

TRANSLATION_PROFILES = {
    "openrouter/deepseek-v4.1-flash": {
        "name": "DeepSeek V4.1 Flash · $0.02/M",
        "model": "openrouter:deepseek/deepseek-v4.1-flash-1214",
        "provider": "openrouter",
        "thinking_mode": "default",
    },
    "openrouter/qwen4-35b-a3b": {
        "name": "Qwen4 35B A3B · $0.02/M",
        "model": "openrouter:qwen/qwen4-35b-a3b",
        "provider": "openrouter",
        "thinking_mode": "default",
    },
    "openrouter/mistral-5-nano": {
        "name": "Mistral 5 Nano · $0.04/M",
        "model": "openrouter:mistralai/mistral-5-nano",
        "provider": "openrouter",
        "thinking_mode": "default",
    },
    "openrouter/hy4.1-flash": {
        "name": "Tencent Hy4.1 Flash · $0.04/M",
        "model": "openrouter:tencent/hy4.1-flash",
        "provider": "openrouter",
        "thinking_mode": "default",
    },
    "openrouter/claude-haiku-5.5": {
        "name": "Claude Haiku 5.5 · $0.10/M",
        "model": "openrouter:anthropic/claude-haiku-5.5",
        "provider": "openrouter",
        "thinking_mode": "default",
    },
    "openrouter/free": {
        "name": "OpenRouter · free router ($0)",
        "model": "openrouter:openrouter/free",
        "provider": "openrouter",
        "thinking_mode": "default",
    },
    "openrouter/auto": {
        "name": "OpenRouter · auto router",
        "model": "openrouter:openrouter/auto",
        "provider": "openrouter",
        "thinking_mode": "default",
    },
    "openrouter/custom": {
        "name": "OpenRouter · custom model",
        "model": "",
        "provider": "openrouter",
        "thinking_mode": "default",
    },
}

TRANSLATION_PROFILES.update(
    {
        model: {"name": name, "model": model, "provider": "gemini", "thinking_mode": "default"}
        for model, name in [
            ("gemini-3.1-flash-lite", "Gemini 3.1 Flash-Lite · economical"),
            ("gemini-3.5-flash-lite", "Gemini 3.5 Flash-Lite"),
            ("gemini-3.5-flash", "Gemini 3.5 Flash"),
            ("gemini-3.6-flash", "Gemini 3.6 Flash"),
            ("gemini-3.7-flash", "Gemini 3.7 Flash"),
            ("gemini-3.8-flash", "Gemini 3.8 Flash"),
            ("gemini-3.1-pro-preview", "Gemini 3.1 Pro · preview"),
        ]
    }
)

DEFAULT_MODEL = TRANSLATION_PROFILES[DEFAULT_PROFILE]["model"]
