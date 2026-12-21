FROM python:3.12-slim

WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1

COPY Website/app.py ./app.py

COPY Website/site/ ./site/

COPY Website/study/models.json ./study/models.json

COPY Website/study/metrics.csv ./study/metrics.csv

COPY Website/study/predictions.csv ./study/predictions.csv

COPY Website/study/pm25_weather_merged.csv ./study/pm25_weather_merged.csv

RUN python -m compileall -q app.py site/outlook.py site/smog.py

RUN python -c "import app; assert len(app.cities) == 11"

USER 10001

EXPOSE 8080

CMD ["python", "-B", "app.py", "--no-browser"]