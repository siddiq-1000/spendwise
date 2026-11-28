FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY app ./app
COPY run.py .
RUN mkdir -p /app/data
ENV PORT=3000
ENV HOST=0.0.0.0
EXPOSE 3000
# Container-local SQLite is ephemeral. For durable use, mount /app/data
# in a local Docker run or migrate to an authenticated durable data service.
CMD ["python", "run.py"]
