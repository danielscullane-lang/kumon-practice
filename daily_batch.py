#!/usr/bin/env python3
"""
Daily Question Batch
Selects 100 questions from question_bank.csv, rotating through subject groups by day,
and appends them to the Google Sheet that the Kumon Practice app reads from.
"""

import os
import csv
import random
from datetime import date
from google.oauth2.credentials import Credentials
from googleapiclient.discovery import build

# Subject rotation -- 9 groups, cycles by day-of-year
SUBJECTS = [
    'Maths',
    'Science',
    'English',
    'Humanities',
    'French',
    'Computing',
    'Music',
    '11+',
    'Decisions',
]

QUESTIONS_PER_DAY = 100

# Sheet where the app reads its questions from
SHEET_ID = '1UkEFarN2PFPSrOR__g7l3FNroLoaJplAd06XOzCNxj4'

# The published CSV URL in the app corresponds to gid=1666720593
TAB_GID = '1666720593'


def get_credentials():
    client_id = os.environ['GOOGLE_CLIENT_ID']
    client_secret = os.environ['GOOGLE_CLIENT_SECRET']
    refresh_token = os.environ['GOOGLE_REFRESH_TOKEN']

    creds = Credentials(
        token=None,
        refresh_token=refresh_token,
        token_uri='https://oauth2.googleapis.com/token',
        client_id=client_id,
        client_secret=client_secret,
        scopes=['https://www.googleapis.com/auth/spreadsheets'],
    )
    return creds


def get_tab_name(service):
    spreadsheet = service.spreadsheets().get(spreadsheetId=SHEET_ID).execute()
    for sheet in spreadsheet.get('sheets', []):
        props = sheet.get('properties', {})
        if str(props.get('sheetId')) == TAB_GID:
            return props.get('title')
    raise ValueError(f"No tab found with gid {TAB_GID}")


def load_questions(subject):
    bank_path = os.path.join(os.path.dirname(__file__), 'question_bank.csv')
    questions = []
    with open(bank_path, newline='', encoding='utf-8') as f:
        reader = csv.DictReader(f)
        for row in reader:
            if row.get('Subject', '').strip() == subject:
                q = row.get('Question', '').strip()
                a = row.get('Answer', '').strip()
                if q and a:
                    questions.append(row)
    return questions


def pick_questions(questions, n):
    if len(questions) <= n:
        return questions
    return random.sample(questions, n)


def to_row(q):
    return [
        q.get('Subject', ''),
        q.get('Age_Band', ''),
        q.get('Paper_Number', ''),
        q.get('Question_Number', ''),
        q.get('Topic', ''),
        q.get('Question', ''),
        q.get('Answer', ''),
        q.get('Marks', ''),
        q.get('Notes', ''),
    ]


def main():
    day_of_year = date.today().timetuple().tm_yday
    subject = SUBJECTS[day_of_year % len(SUBJECTS)]
    print(f"Day {day_of_year} -> subject: {subject}")

    all_questions = load_questions(subject)
    print(f"Found {len(all_questions)} questions for {subject}")

    if not all_questions:
        print(f"No questions found for {subject} in question_bank.csv — skipping")
        return

    selected = pick_questions(all_questions, QUESTIONS_PER_DAY)
    print(f"Selected {len(selected)} questions")

    try:
        creds = get_credentials()
        service = build('sheets', 'v4', credentials=creds)
    except Exception as e:
        print(f"ERROR: Failed to authenticate with Google Sheets API: {e}")
        print("Check that GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET and GOOGLE_REFRESH_TOKEN secrets are valid.")
        print("Re-run generate_token.py locally to create new credentials.")
        raise SystemExit(1)

    tab_name = get_tab_name(service)
    print(f"Appending to tab: {tab_name!r}")

    rows = [to_row(q) for q in selected]

    body = {'values': rows}
    result = service.spreadsheets().values().append(
        spreadsheetId=SHEET_ID,
        range=f"'{tab_name}'!A:I",
        valueInputOption='RAW',
        insertDataOption='INSERT_ROWS',
        body=body,
    ).execute()

    updates = result.get('updates', {})
    print(f"Appended {updates.get('updatedRows', 0)} rows to {updates.get('updatedRange', '?')}")


if __name__ == '__main__':
    main()
