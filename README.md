## Run Locally

```bash
#Terminal 1 (Backend):
cd foodscore/backend
python -m venv venv
source venv/bin/activate  # Windows: venv\Scripts\activate
pip install -r requirements.txt
python -m uvicorn main:app --reload --port 8000

#Terminal 2 (frontend):
cd foodscore/frontend
npm install
npm run dev
