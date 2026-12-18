# Football Quiz

Type-your-answer football quiz covering players and teams from the last 30 years. Needs Python 3 and an OpenAI API key.

1. Paste your key into `.env` after `OPENAI_API_KEY=`.
2. Run `python3 server.py`
3. Open http://localhost:3000

Every 2 correct answers moves you up a level, through 8 levels. Level names, difficulty and pace are at the top of
`server.py`. Models can be changed in `.env`.
