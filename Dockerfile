# syntax=docker/dockerfile:1
ARG REPOSITORY=unknown
FROM python:3.12-slim

LABEL org.opencontainers.image.source=${REPOSITORY}

# System dependencies required by rasterio / pyproj / shapely (GDAL, PROJ, GEOS)
RUN apt-get update && apt-get install -y --no-install-recommends \
        build-essential \
        curl \
        libgdal-dev \
        libgeos-dev \
        libproj-dev \
        gdal-bin \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Install Python dependencies first (better layer caching)
COPY requirements.txt requirements.lock ./
RUN pip install --no-cache-dir -r requirements.lock

# Copy application code
COPY app.py build.py config.py classify.py tiles.py pipeline.py extensions.py models.py auth.py places.py ./
COPY static ./static
COPY probability.png ./
COPY migrations ./migrations

# Entrypoint applies pending migrations on startup, then runs the app.
COPY docker-entrypoint.sh .
RUN chmod +x docker-entrypoint.sh
ENTRYPOINT ["/app/docker-entrypoint.sh"]

ENV DATA_DIR=/app/data
ENV FLASK_HOST=0.0.0.0
ENV FLASK_PORT=5000
ENV FLASK_DEBUG=false

EXPOSE 5000

CMD ["python", "app.py"]
