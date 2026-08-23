import unittest
from unittest.mock import Mock, patch

from postgrest.exceptions import APIError

from app.services import vector_store


class VectorStoreSchemaTests(unittest.TestCase):
    @patch("app.services.vector_store.get_client")
    def test_ensure_schema_raises_clear_error_when_documents_table_is_missing(self, mock_get_client):
        client = Mock()
        client.table.return_value.select.return_value.limit.return_value.execute.side_effect = APIError(
            {
                "message": "Could not find the table 'public.documents' in the schema cache",
                "code": "PGRST205",
            }
        )
        mock_get_client.return_value = client

        with self.assertRaisesRegex(RuntimeError, "supabase/schema.sql|public.documents|PGRST205"):
            vector_store.ensure_schema()


if __name__ == "__main__":
    unittest.main()
