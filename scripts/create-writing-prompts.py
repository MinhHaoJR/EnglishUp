"""Writes src/data/writing.json: 50 writing tasks for every level from A1 to C2, all written for EnglishUp.

A1 and A2 (the original w1-w3 kept from writing.json, then the blocks below, 2026-11-11) are practice tasks; each
line is: title | topic code | genre code | prompt | checklist items separated by " ; ". Their four guiding
questions come from scripts/content/writing-questions.txt (lines "id | question ; question ; question ; question").

B1 to C2 follow the VSTEP writing paper (rewritten 2026-11-25) and come from scripts/content/writing-vstep.jsonl,
one JSON object per line with id, level, topic, task (1 = reply to an email, at least 120 words; 2 = essay on an
article extract, at least 250 words), title, context, source, prompt, checklist and questions.
Run: python scripts/create-writing-prompts.py
"""
import json
import pathlib

TOPICS = {
    "DL": "Daily life", "TR": "Travel", "WK": "Work", "FD": "Food", "HE": "Health", "TE": "Technology",
    "EN": "Environment", "ED": "Education", "SH": "Shopping", "CO": "Communication", "PF": "People and family",
    "HS": "Hobbies and sport", "TP": "Transport", "NW": "Nature and weather", "HF": "Home and furniture",
    "PT": "Places in town", "MS": "Money and shopping", "AN": "Animals",
}
GENRES = {"e": "email", "o": "opinion", "d": "description", "s": "story"}
WORDS = {"A1": (30, 60), "A2": (60, 100)}
LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"]
# VSTEP asks for at least 120 words (Task 1, 20 minutes) and 250 words (Task 2, 40 minutes).
VSTEP_WORDS = {1: (120, 180), 2: (250, 350)}

QUESTIONS = pathlib.Path(__file__).resolve().parent / "content" / "writing-questions.txt"
VSTEP = pathlib.Path(__file__).resolve().parent / "content" / "writing-vstep.jsonl"
PROMPTS = {}

PROMPTS["A1"] = """
About me | PF | d | Write about yourself. Give your name, your age, where you live and one thing you like. | Say your name and age. ; Say where you live. ; Add one thing you like.
My best friend | PF | d | Describe your best friend. Write what your friend looks like and what you do together. | Give your friend's name. ; Describe how your friend looks. ; Say one thing you do together.
My bedroom | HF | d | Describe your bedroom. Write about the furniture, the colours and your favourite thing in the room. | Name three pieces of furniture. ; Use colour words. ; Say your favourite thing and why.
Can I borrow your book? | CO | e | Write a short message to a classmate. Ask to borrow a book and say when you can give it back. | Start with "Hi" and the name. ; Ask politely with "Can I...?". ; Say a day to give it back.
My morning | DL | d | Write about what you do every morning, from getting up to leaving home. | Use the present simple. ; Use first, then and after that. ; Write at least five actions.
My favourite food | FD | o | What is your favourite food? Write what it is, when you eat it and why you like it. | Name the food. ; Say when you eat it. ; Give one reason with "because".
A postcard from the beach | TR | e | You are on holiday at the beach. Write a postcard to a friend about the weather, the hotel and what you do. | Write about the weather. ; Describe the hotel. ; Say two things you do.
The people in my family | PF | d | Write about the people in your family. Say who they are and one thing about each person. | Name each person. ; Use "is" and "has". ; Write one fact about each person.
A day at my school | ED | d | Write about a normal day at your school or class. What subjects do you have, and which one do you like? | Name your subjects. ; Say your favourite subject and why. ; Use the present simple.
Last weekend | DL | s | Write about what you did last weekend. Use the past simple. | Use past verbs such as went, played and ate. ; Say where you went. ; Say how you felt.
A shopping list for a party | SH | d | You are having a small party. Write a shopping list and say why you need some of the things. | List at least five things. ; Use numbers or "some". ; Say why you need two of them.
My town | PT | d | Describe your town. What places are there, and where do you like to go? | Name four places. ; Use "there is" and "there are". ; Say your favourite place.
Come to my birthday party | CO | e | Invite a friend to your birthday party. Say the day, the time and the place. | Say what the party is for. ; Give the day, time and place. ; Ask your friend to reply.
The weather today | NW | d | Describe the weather today and say what you want to do because of it. | Say what the weather is like. ; Use words like sunny, cold or windy. ; Say one thing you want to do.
A pet I like | AN | d | Describe your pet, or a pet you would like to have. Say what it looks like and what it eats. | Name the animal. ; Describe its size and colour. ; Say what it eats.
How I get to school | TP | d | Write how you travel to school or work every day. Say how long it takes and what you see on the way. | Say how you travel. ; Say how long it takes. ; Name two things you see.
Thank you for your help | CO | e | Write a short note to thank a neighbour who helped you carry your bags. | Say thank you at the start. ; Say what the neighbour did. ; End with a kind sentence.
My favourite sport | HS | o | What sport do you like to play or watch? Write why you like it and when you play or watch it. | Name the sport. ; Say when you play or watch it. ; Give a reason with "because".
A healthy day | HE | d | Write about a healthy day: what you eat, what you drink and what you do to stay well. | Name healthy food and drinks. ; Name one activity. ; Use times of the day.
My phone | TE | d | Describe your phone or computer. What do you use it for every day? | Describe how it looks. ; Write three things you use it for. ; Say if you like it.
Dinner at a restaurant | FD | s | Write a short story about a visit to a restaurant. What did you order, and was it good? | Say who you went with. ; Say what you ordered. ; Say if the food was good.
A job I like | WK | o | Which job do you like? Write what this worker does and why you want the job. | Name the job. ; Say what the worker does. ; Give one reason.
My English class | ED | d | Describe your English class: the teacher, the classroom and what you do in class. | Describe the teacher. ; Describe the room. ; Say two things you do in class.
I lost my bag | TR | e | You lost your bag on a bus. Write a message to the bus company. Describe the bag and say what is in it. | Say when and where you lost it. ; Describe the bag. ; List what is in it.
A clean street | EN | o | Is your street clean? Write two things people can do to keep it clean. | Say if your street is clean. ; Give two ideas. ; Use "can" or "should".
A family photo | PF | d | Describe a family photo. Who is in it, where are they, and what are they doing? | Say who is in the photo. ; Say where they are. ; Use the present continuous.
My favourite clothes | SH | d | Describe your favourite clothes. Say the colours and when you wear them. | Name the clothes. ; Use colour words. ; Say when you wear them.
My hobby | HS | d | Write about your hobby. When did you start it, and how often do you do it? | Name your hobby. ; Say when you started. ; Say how often you do it.
A rainy afternoon | NW | s | Write a short story about a rainy afternoon. What happened, and what did you do? | Use the past simple. ; Say where you were. ; Say what you did.
I am ill today | ED | e | You are ill today. Write a short message to your teacher. Say why you cannot come and ask for the homework. | Say you are ill. ; Say you cannot come. ; Ask about the homework.
My kitchen | HF | d | Describe your kitchen and say what you like to cook there. | Name things in the kitchen. ; Use "there is" or "there are". ; Say what you cook.
Hello from Viet Nam | CO | e | Write a first message to a new online friend in another country. Tell them about yourself and ask two questions. | Say hello and your name. ; Write two facts about you. ; Ask two questions.
Plans for Saturday | DL | e | Write a message to a friend about your plans for Saturday and invite them to join you. | Say your plans. ; Invite your friend. ; Give a time to meet.
The shop near my home | SH | d | Describe a market or shop near your home. What can you buy there? | Say where it is. ; Name four things you can buy. ; Say if it is cheap or expensive.
The best day of the week | DL | o | Which day of the week do you like best? Write why. | Name the day. ; Say what you do on that day. ; Give a reason.
A trip by train | TP | s | Write about a train or bus trip you took. Where did you go, and what did you see? | Say where you went. ; Say how long the trip was. ; Name two things you saw.
My dream holiday | TR | d | Describe your dream holiday. Where do you want to go, and what do you want to do? | Name the place. ; Use "I want to" or "I would like to". ; Name three activities.
At the doctor's | HE | s | Write about a time you visited the doctor. What was wrong, and what did the doctor say? | Say what was wrong. ; Say what the doctor said. ; Say how you felt after.
A park I know | EN | d | Describe a park or garden you know. What plants and trees are there, and what do people do there? | Name the park. ; Describe the plants and trees. ; Say what people do there.
The app I use most | TE | o | Which app do you use most? Write what it does and why you like it. | Name the app. ; Say what it does. ; Give two reasons you like it.
My breakfast | FD | d | Describe your breakfast. What do you eat and drink, and who makes it? | Name your food and drink. ; Say what time you eat. ; Say who makes it.
A busy day for a nurse | WK | s | Write about a busy day for a worker you know, such as a nurse or a shop assistant. | Name the job. ; Use the past simple. ; Write three things the worker did.
My neighbour | PF | d | Describe one of your neighbours. What does your neighbour do, and are you friends? | Describe the neighbour. ; Say their job or hobby. ; Say if you are friends.
A present for Mum | SH | e | Write a message to your brother or sister about a present for your mother. Suggest one present and its price. | Suggest a present. ; Give the price. ; Ask for their opinion.
Sports day at school | HS | s | Write about a sports day or a game you played at school. | Say what game it was. ; Say who played. ; Say who won.
My favourite season | NW | o | Which season do you like best? Write about the weather and the things you do then. | Name the season. ; Describe the weather. ; Say two things you do.
How to find my house | CO | e | A friend is coming to your home for the first time. Write a message telling them how to get there from the bus stop. | Use turn left, turn right and go straight. ; Name one place on the way. ; Say the house number or colour.
Drink more water | HE | o | Why is water important? Write how much water you drink and when you drink it. | Say why water is important. ; Say how much you drink. ; Say when you drink it.
Saving for something | MS | o | Do you save money? Write about one thing you want to buy and how you save for it. | Name the thing you want. ; Say how much it costs. ; Say how you save.
A new café in town | PT | d | A new café opened in your town. Describe it and say if you want to go there. | Say where it is. ; Describe the café. ; Say if you want to go.
"""

PROMPTS["A2"] = """
A school trip I remember | ED | s | Write about a class trip you remember. Where did you go, what did you do, and what was the best part? | Use the past simple. ; Say where and when you went. ; Describe the best moment.
I need a new appointment | HE | e | Write an email to a dental clinic. You cannot come to your appointment on Tuesday. Explain why and ask for a new time. | Say which appointment you have. ; Give a short reason. ; Suggest two other times.
My neighbourhood has changed | PT | d | Describe how your neighbourhood has changed in the last few years. What is new, and what has stayed the same? | Use the present perfect for changes. ; Mention at least two new things. ; Say how you feel about the changes.
An app I could not live without | TE | d | Describe an app you use often. Explain what it does, how often you use it and one thing you would change. | Name the app and its main use. ; Say how often you use it. ; Suggest one improvement.
My first online order | SH | s | Write about a time you bought something online. Did it arrive on time, and were you happy with it? | Say what you bought and why. ; Describe the delivery. ; Say whether you would buy there again.
Alone or with a roommate? | HF | o | Is it better to live alone or with a roommate? Give your opinion with two reasons. | State your opinion clearly. ; Give two reasons. ; End with a short conclusion.
Thank you, host family | TR | e | You stayed with a host family abroad. Write an email to thank them and say what you enjoyed most. | Thank them at the start. ; Mention two things you enjoyed. ; Invite them to visit you.
My first day at work | WK | s | Write about your first day at a job or a new class. What happened, and how did you feel at the end of the day? | Describe the place and the people. ; Say what you did. ; Describe your feelings.
The gym near my house | HS | d | Describe a sports club or gym near your home: the place, the activities and the price. | Describe the place. ; Name three activities. ; Say if it is good value.
Eating out or cooking at home? | FD | o | Do you prefer eating at restaurants or cooking at home? Explain why. | Give your choice. ; Compare cost and health. ; Use "better" or "cheaper than".
Welcome to the team | WK | e | A new colleague starts next week. Write an email to welcome them and explain three things about the office. | Welcome the colleague. ; Explain three things about the office. ; Offer help.
The best present I ever got | PF | s | Write about the best present you have ever received. Who gave it to you, and why was it special? | Say who gave it and when. ; Describe the present. ; Explain why it was special.
Rules in our home | PF | d | Describe the rules in your home, for example about chores, screens or bedtime. Do you think they are fair? | Describe three rules. ; Use "have to" and "can't". ; Say whether they are fair.
Wrong size shoes | SH | e | You received the wrong size shoes from an online shop. Write an email to explain the problem and ask for a change. | Give your order details. ; Explain the problem. ; Say what you want the shop to do.
Where I relax | DL | d | Describe a place where you relax. What can you see and hear there? | Say where it is. ; Use words for sounds and sights. ; Say why it helps you relax.
Recycling bins in every classroom | EN | o | Should every school have recycling bins in each classroom? Give your opinion and one example. | Give your opinion. ; Give one example. ; Mention one possible problem.
The day everything went wrong | TR | s | Write about a trip where something went wrong, such as a late train or a lost ticket. How did you solve the problem? | Describe the problem. ; Say what you did. ; Say what you learned.
Learning something new | ED | d | Describe a skill you are learning now, such as cooking or playing the guitar. How do you practise? | Name the skill. ; Describe how you practise. ; Say what is difficult.
Tips for a tired friend | HE | e | Your friend feels tired all the time. Write an email with three pieces of advice. | Show that you care. ; Give three pieces of advice. ; Use "should" or "why don't you".
A festival in my country | DL | d | Describe a festival or holiday in your country: when it is, what people eat and what they do. | Say when it is. ; Describe the food. ; Describe two activities.
Online or in the classroom? | ED | o | Do you prefer online lessons or lessons in a classroom? Give two reasons. | Give your preference. ; Give two reasons. ; Mention one advantage of the other choice.
Booking a hotel room | TR | e | Write an email to a hotel to book a room for two nights. Ask about breakfast and parking. | Give the dates. ; Say what room you want. ; Ask two questions.
Someone I admire | PF | d | Describe a person you admire, such as a teacher or a relative. What do they do, and why do you admire them? | Say who the person is. ; Describe what they do. ; Give two reasons.
A walk in the hills | NW | s | Write about a walk in the countryside or a park. What did you see, and what happened? | Describe the place. ; Say what you saw. ; Say what happened.
Too much time on phones? | TE | o | Do young people spend too much time on their phones? Give your opinion with examples. | Give your opinion. ; Give two examples. ; Suggest one change.
My ideal home | HF | d | Describe your ideal home: where it is, how many rooms it has and what is special about it. | Say where it is. ; Describe the rooms. ; Describe one special thing.
Music after midnight | CO | e | Your neighbour plays loud music late at night. Write a polite note asking them to turn it down. | Be polite. ; Explain the problem. ; Suggest a solution.
A morning at the market | SH | s | Write about a visit to a busy market. What did you buy, and who did you talk to? | Describe the market. ; Say what you bought. ; Describe a conversation.
Buses and trains in my city | TP | d | Describe public transport in your city. Is it cheap, fast and clean? | Name the types of transport. ; Talk about price and speed. ; Say what could be better.
A lunch I like to make | FD | d | Describe a healthy lunch you like to make. What do you need, and how long does it take? | List the ingredients. ; Describe the steps. ; Say why it is healthy.
How can I join? | HS | e | Write an email to a club, for example a running or chess club, asking how to join, when they meet and how much it costs. | Say why you are writing. ; Ask three questions. ; End politely.
Saving electricity at home | EN | d | Describe three things your family does or could do to save electricity at home. | Describe three actions. ; Say why each one helps. ; Use "could" for new ideas.
The surprise | PF | s | Write a story about a surprise party or a surprise visit. Who planned it, and how did the person react? | Say who planned it. ; Describe the moment of surprise. ; Describe the reaction.
Should students work at weekends? | WK | o | Is it a good idea for students to work at weekends? Give your opinion with reasons. | Give your opinion. ; Give two reasons. ; Mention school work.
How I study | ED | d | Describe how and when you study. Where do you sit, and what helps you concentrate? | Say when you study. ; Describe the place. ; Give two things that help you.
The wallet on the bench | DL | s | Write a story about finding something that someone had lost. What did you do next? | Say what you found and where. ; Say what you did. ; Describe the ending.
Information about a course | ED | e | Write an email to a language school asking about class times, the price and the level test. | Introduce yourself. ; Ask about times, price and the test. ; Thank them.
My favourite café | FD | d | Describe a café you like: what it looks like, what you order and why you go there. | Describe the café. ; Say what you order. ; Say why you go there.
A day without the internet | TE | s | Imagine the internet stopped working for a whole day. Write what you did instead. | Describe the problem. ; Say what you did instead. ; Say how you felt.
Visiting a friend in hospital | HE | s | Write about visiting someone in hospital. What did you bring, and what did you talk about? | Say who you visited. ; Say what you brought. ; Describe the visit.
Should more people cycle? | TP | o | Should more people cycle to work or school? Give two advantages and one problem. | Give two advantages. ; Give one problem. ; Give your opinion.
A picnic on Sunday | DL | e | Write an email to friends to plan a picnic. Suggest a place, a time and what each person should bring. | Suggest a place and time. ; Give each person a job. ; Ask them to reply.
The rainy season | NW | d | Describe the rainy season, or winter, where you live. How does it change daily life? | Describe the weather. ; Give two changes in daily life. ; Say if you like it.
Where my money goes | MS | d | Describe how you spend and save money each week. What do you spend most on? | Say what you spend money on. ; Say how you save. ; Say what you spend most on.
I forgot your birthday | CO | e | You forgot your friend's birthday. Write a message to say sorry and suggest a way to celebrate later. | Say sorry. ; Give a reason without excuses. ; Suggest a plan.
A teacher who helped me | ED | d | Describe a teacher who helped you. What did they do that was different? | Describe the teacher. ; Say what they did. ; Say how it helped you.
The best time to visit my country | TR | o | Which is the best time of year to visit your country? Explain why. | Name the season or month. ; Give two reasons. ; Suggest one place to visit.
"""


def vstep_task(v):
    task = v["task"]
    assert task in (1, 2), v["id"]
    for key in ("title", "context", "source", "prompt"):
        assert isinstance(v[key], str) and v[key].strip(), (v["id"], key)
    assert len(v["checklist"]) == 3 and all(c.strip() for c in v["checklist"]), v["id"]
    assert len(v["questions"]) == 4 and all(q.strip().endswith("?") for q in v["questions"]), v["id"]
    if task == 2:
        assert v["context"].startswith("Read the following text from an article about"), v["id"]
        assert v["prompt"].startswith("Write an essay to an educated reader"), v["id"]
    else:
        assert v["context"].rstrip().endswith("Read part of the email below."), v["id"]
    lo, hi = VSTEP_WORDS[task]
    return {"id": v["id"], "title": v["title"].strip(), "level": v["level"], "topic": v["topic"],
            "genre": "email" if task == 1 else "opinion", "prompt": v["prompt"].strip(),
            "minWords": lo, "maxWords": hi, "checklist": [c.strip() for c in v["checklist"]],
            "questions": [q.strip() for q in v["questions"]], "exam": f"vstep{task}",
            "context": v["context"].strip(), "source": v["source"].strip()}


def main():
    path = pathlib.Path(__file__).resolve().parent.parent / "src" / "data" / "writing.json"
    vstep = {}
    for line in filter(None, (l.strip() for l in VSTEP.read_text(encoding="utf-8").splitlines())):
        v = json.loads(line)
        assert v["level"] in LEVELS[2:] and v["id"] not in vstep, v["id"]
        vstep[v["id"]] = vstep_task(v)
    questions = {}
    for line in filter(None, (l.strip() for l in QUESTIONS.read_text(encoding="utf-8").splitlines())):
        pid, rest = (part.strip() for part in line.split(" | "))
        items = [q.strip() for q in rest.split(" ; ")]
        assert len(items) == 4 and all(q.endswith("?") for q in items), pid
        questions[pid] = items

    # The original w1-w10 keep their place: A2 ones as they are, B1/B2 ones replaced by their VSTEP version.
    out = []
    for p in json.loads(path.read_text(encoding="utf-8")):
        if int(p["id"][1:]) <= 10:
            out.append(vstep.pop(p["id"]) if p["id"] in vstep else
                       {k: p[k] for k in ("id", "title", "level", "topic", "genre", "prompt", "minWords",
                                          "maxWords", "checklist")})
    n = 10
    for level, block in PROMPTS.items():
        lo, hi = WORDS[level]
        for line in filter(None, (l.strip() for l in block.strip().splitlines())):
            title, topic, genre, prompt, checklist = (part.strip() for part in line.split(" | "))
            items = [c.strip() for c in checklist.split(" ; ")]
            assert len(items) >= 3 and all(items), title
            n += 1
            out.append({"id": f"w{n}", "title": title, "level": level, "topic": TOPICS[topic],
                        "genre": GENRES[genre], "prompt": prompt, "minWords": lo, "maxWords": hi,
                        "checklist": items})
    out += sorted(vstep.values(), key=lambda v: int(v["id"][1:]))
    practice = {p["id"] for p in out if "exam" not in p}
    assert set(questions) == practice, set(questions) ^ practice
    for p in out:
        if p["id"] in questions:
            p["questions"] = questions[p["id"]]
    ids = [p["id"] for p in out]
    assert len(set(ids)) == len(ids)
    titles = [p["title"].lower() for p in out]
    assert len(set(titles)) == len(titles), [t for t in titles if titles.count(t) > 1]
    counts = {lv: sum(1 for p in out if p["level"] == lv) for lv in LEVELS}
    assert all(c == 50 for c in counts.values()), counts
    for level in LEVELS[2:]:
        tasks = [p["exam"] for p in out if p["level"] == level]
        assert tasks.count("vstep1") == 25 and tasks.count("vstep2") == 25, (level, tasks.count("vstep1"))
    path.write_text(json.dumps(out, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(len(out), "prompts", counts)


main()
