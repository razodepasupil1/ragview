import psycopg2
from pgvector.psycopg2 import register_vector

from app.core.config import settings


def connect():
    connection = psycopg2.connect(settings.database_url)
    register_vector(connection)
    return connection
