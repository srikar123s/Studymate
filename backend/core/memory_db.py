# In-memory storage for the application
# WARNING: All data will be lost on application restart.

db = {
    "users": {},
    "subjects": {},
    "topics": {},
    "study_sessions": {},
    "chat_messages": {}
}

# Example user structure in db["users"]:
# {
#     "user_id_1": {"id": "user_id_1", "email": "test@example.com", "hashed_password": "...", ...},
#     "user_id_2": {"id": "user_id_2", "email": "test2@example.com", "hashed_password": "...", ...}
# }
