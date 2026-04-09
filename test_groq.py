import os
from groq import Groq

# Groq API Key
GROQ_API_KEY = os.getenv("GROQ_API_KEY", "").strip()
client = Groq(api_key=GROQ_API_KEY) if GROQ_API_KEY else None

try:
    if not client:
        raise RuntimeError("GROQ_API_KEY ortam degiskeni tanimli degil.")
    completion = client.chat.completions.create(
        model="llama-3.3-70b-versatile",
        messages=[{"role": "user", "content": "Test."}],
        max_tokens=10
    )
    print("Bağlantı Başarılı!")
    print(completion.choices[0].message.content)
except Exception as e:
    print(f"Hata oluştu: {e}")
