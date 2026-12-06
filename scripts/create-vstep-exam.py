"""Writes src/data/vstep.json: full VSTEP (levels 3-5) practice tests written for EnglishUp on 2026-12-06.

Every test follows the format the Ministry of Education and Training set in Decision 729/QĐ-BGDĐT (11 March 2015):
- Listening, about 40 minutes, each recording heard once: Part 1 has 8 short announcements, instructions or exchanges
  with one question each, Part 2 three conversations with four questions each, Part 3 three talks or lectures with
  five questions each (35 questions).
- Reading, 60 minutes: four passages of about 400-550 words with ten questions each (40 questions); at least one
  passage is set in Vietnam or Southeast Asia, and the last one is literary.
- Writing, 60 minutes: Task 1 answers an email in at least 120 words (about 20 minutes), Task 2 is an essay of at
  least 250 words on an article extract (about 40 minutes, and it counts double).
- Speaking, 12 minutes: Part 1 social interaction (two topics, three questions each, 3 minutes), Part 2 solution
  discussion (a situation with three options, 1 minute to prepare, 4 minutes in all), Part 3 topic development (a
  topic with a mind map and follow-up questions, 1 minute to prepare, 5 minutes in all).
All the scripts, passages and tasks are original; none is copied from a real test.

Every listening and reading question has four options, written with the right one first; the saved order is shuffled
by a hash of the question id. Every evidence must be an exact part of one line of the recording, or of the passage,
and the script refuses a test otherwise; it also checks the counts above and the passage lengths.
Run: python scripts/create-vstep-exam.py
"""
import hashlib
import json
import pathlib
import re

# ---------------------------------------------------------------- test 1

LISTENING_1 = [
    # Part 1: eight short recordings, one question each.
    {
        "part": 1,
        "speakers": [("Announcer", "female")],
        "lines": [
            ("Announcer", "Attention, please. The nine fifteen train to Hai Phong will now leave from platform four "
             "instead of platform two, because of repair work on the tracks. Passengers for Hai Phong, please make "
             "your way to platform four. The train is still expected to leave on time."),
        ],
        "questions": [
            ("Which platform will the Hai Phong train leave from?",
             "Platform four", "Platform two", "Platform nine", "Platform five",
             "The announcer says the train will now leave from platform four.",
             "will now leave from platform four instead of platform two"),
        ],
    },
    {
        "part": 1,
        "speakers": [("Receptionist", "male")],
        "lines": [
            ("Receptionist", "Hello, this is Tuan from Bright Smile Dental Clinic. I'm calling to remind Ms Hoa about "
             "her appointment tomorrow. Unfortunately, Dr Lan is ill, so we need to move it from ten a.m. to three "
             "p.m. on the same day. If that time doesn't suit you, please call us back before six this evening."),
        ],
        "questions": [
            ("Why is the man calling?",
             "To change the time of an appointment", "To cancel an appointment completely",
             "To ask Ms Hoa to pay a bill", "To introduce a new dentist",
             "The appointment stays on the same day but moves from 10 a.m. to 3 p.m.",
             "we need to move it from ten a.m. to three p.m. on the same day"),
        ],
    },
    {
        "part": 1,
        "speakers": [("Customer", "female"), ("Assistant", "male")],
        "lines": [
            ("Customer", "Excuse me, I bought this jacket here last week, but it's too small. Can I change it for a "
             "larger one?"),
            ("Assistant", "I'm sorry, we've sold out of the larger sizes in blue. You could choose a different "
             "colour, or I can give you your money back."),
            ("Customer", "I'd rather have the money, thanks."),
        ],
        "questions": [
            ("What will the woman probably do?",
             "Get her money back", "Buy the same jacket in a larger size", "Choose a jacket in another colour",
             "Wait for new jackets to arrive",
             "She prefers the refund to another colour.",
             "I'd rather have the money, thanks."),
        ],
    },
    {
        "part": 1,
        "speakers": [("Teacher", "female")],
        "lines": [
            ("Teacher", "Before you start the experiment, put on your safety glasses and tie back long hair. Read all "
             "the steps on the card first. Don't touch the hot plate with bare hands; use the gloves on your table. "
             "When you finish, wash your equipment and leave it by the sink."),
        ],
        "questions": [
            ("What should the students do when they finish?",
             "Wash the equipment and leave it by the sink", "Put on their safety glasses",
             "Read the steps on the card again", "Give the gloves back to the teacher",
             "The last instruction is about what to do at the end.",
             "When you finish, wash your equipment and leave it by the sink."),
        ],
    },
    {
        "part": 1,
        "speakers": [("Presenter", "male")],
        "lines": [
            ("Presenter", "And now the weather for the weekend. Saturday will start sunny in Ha Noi, but heavy rain "
             "is expected in the afternoon, so take an umbrella if you're going out after lunch. Sunday will be "
             "cooler and dry, at around twenty-four degrees, a perfect day for a walk around the lake."),
        ],
        "questions": [
            ("When is it likely to rain?",
             "On Saturday afternoon", "On Saturday morning", "On Sunday morning", "All weekend",
             "Saturday starts sunny, and the rain comes in the afternoon; Sunday is dry.",
             "heavy rain is expected in the afternoon"),
        ],
    },
    {
        "part": 1,
        "speakers": [("Nam", "male"), ("Thu", "female")],
        "lines": [
            ("Nam", "Are we still meeting the clients at eleven?"),
            ("Thu", "No, they called this morning. Their flight from Singapore was delayed, so they'll come to the "
             "office after lunch, at two."),
            ("Nam", "Fine. Then I'll use the morning to finish the price list."),
        ],
        "questions": [
            ("Why has the meeting been moved?",
             "The clients' flight was late", "The office is closed in the morning",
             "The price list is not ready", "The clients prefer to meet after lunch",
             "The clients' flight from Singapore was delayed.",
             "Their flight from Singapore was delayed"),
        ],
    },
    {
        "part": 1,
        "speakers": [("Guide", "female")],
        "lines": [
            ("Guide", "Welcome to the City Museum. Please note that the second floor, with the exhibition on "
             "traditional crafts, is closed today for cleaning. Our cafe on the ground floor is open until five, and "
             "the free guided tour of the history rooms starts at half past ten from the main entrance."),
        ],
        "questions": [
            ("What can visitors NOT see today?",
             "The craft exhibition", "The cafe", "The guided tour", "The history rooms",
             "The second floor, where the craft exhibition is, is closed for cleaning.",
             "the second floor, with the exhibition on traditional crafts, is closed today for cleaning"),
        ],
    },
    {
        "part": 1,
        "speakers": [("Lan", "female"), ("Duc", "male")],
        "lines": [
            ("Lan", "How do you usually get to the university, Duc? By bus?"),
            ("Duc", "I used to, but it took nearly an hour. Since March I've been cycling. It's only twenty-five "
             "minutes, and I save money too."),
        ],
        "questions": [
            ("How does Duc travel to the university now?",
             "By bicycle", "By bus", "On foot", "By motorbike",
             "He took the bus before March; now he cycles.",
             "Since March I've been cycling."),
        ],
    },
    # Part 2: three conversations, four questions each.
    {
        "part": 2,
        "speakers": [("Sarah", "female"), ("Minh", "male")],
        "lines": [
            ("Sarah", "Minh, have you got a minute? We need to plan our presentation for Dr Phuong's class. It's due "
             "next Friday."),
            ("Minh", "Sure. I've been thinking about it. Since our topic is how local businesses can cut plastic "
             "waste, we really need some real examples from Da Nang."),
            ("Sarah", "Exactly. Actually, there's a small grocery shop near my apartment that stopped giving out "
             "plastic bags last year. I could interview the owner and ask how her customers reacted."),
            ("Minh", "That's a great idea. Then I'll put the slides together and find some figures on how much "
             "plastic the city collects every month."),
            ("Sarah", "Good. What do you think about showing a video? I found a documentary about ocean pollution "
             "that's really powerful."),
            ("Minh", "Hmm, I'm not sure. We only have ten minutes in total, and a video of five minutes would take "
             "half of our time. Maybe we could show a short clip of about thirty seconds instead."),
            ("Sarah", "Fair enough. I'll look for the most important part. Shall we meet to put everything together?"),
            ("Minh", "How about Monday morning?"),
            ("Sarah", "I have a lab class then. Tuesday at four would be better, in the library on the second floor."),
            ("Minh", "Tuesday at four is fine. I'll book one of the group study rooms."),
        ],
        "questions": [
            ("What is the presentation about?",
             "How local businesses can reduce plastic waste", "Ocean pollution around the world",
             "The history of a grocery shop in Da Nang", "How the city collects its rubbish",
             "Minh names the topic early in the conversation.",
             "our topic is how local businesses can cut plastic waste"),
            ("What will Sarah do for the presentation?",
             "Interview a shop owner", "Make the slides", "Find figures on plastic waste", "Book a study room",
             "Sarah offers to interview the owner of the grocery shop.",
             "I could interview the owner and ask how her customers reacted."),
            ("Why does Minh not want to show the whole documentary?",
             "It would use too much of their time", "It is not about plastic",
             "The teacher does not allow videos", "Its sound quality is poor",
             "A five-minute video would take half of their ten minutes.",
             "a video of five minutes would take half of our time"),
            ("When will they meet?",
             "On Tuesday afternoon", "On Monday morning", "On Monday afternoon", "On Tuesday morning",
             "Sarah has a lab class on Monday morning and suggests Tuesday at four.",
             "Tuesday at four would be better, in the library on the second floor."),
        ],
    },
    {
        "part": 2,
        "speakers": [("Receptionist", "female"), ("Mr Long", "male")],
        "lines": [
            ("Receptionist", "Good morning, Riverside Hotel Hoi An. How can I help you?"),
            ("Mr Long", "Good morning. I booked a family room for three nights from the twelfth of June, and I'd like "
             "to change the dates if possible."),
            ("Receptionist", "Of course. Could I have your name, please?"),
            ("Mr Long", "Long, Nguyen Van Long. The problem is that my daughter's final exam has been moved to the "
             "twelfth, so we can't leave home until the next day."),
            ("Receptionist", "I see. So you'd like to arrive on the thirteenth and still stay three nights, leaving "
             "on the sixteenth?"),
            ("Mr Long", "That's right. And one more thing: my son is joining us now, so we'll need an extra bed in "
             "the room."),
            ("Receptionist", "No problem. An extra bed costs two hundred thousand dong per night, and breakfast for "
             "him is included."),
            ("Mr Long", "That's reasonable. Do you also offer a shuttle from Da Nang airport?"),
            ("Receptionist", "We do, but it's only free for guests staying four nights or more. For shorter stays "
             "it's three hundred and fifty thousand dong each way."),
            ("Mr Long", "Then a taxi will probably be cheaper for us. We'll take one."),
            ("Receptionist", "All right. I'll send you a new confirmation by email within an hour."),
        ],
        "questions": [
            ("Why does Mr Long want to change his booking?",
             "His daughter has an exam on the day they planned to arrive", "His flight has been cancelled",
             "The family room is too small", "He wants to stay longer in Hoi An",
             "The exam was moved to the twelfth, their first night.",
             "my daughter's final exam has been moved to the twelfth"),
            ("On which day will the family leave the hotel?",
             "16 June", "12 June", "13 June", "15 June",
             "They arrive on the thirteenth and stay three nights.",
             "leaving on the sixteenth"),
            ("What is true about the extra bed?",
             "It costs 200,000 dong a night, with breakfast for the boy", "It is free for children",
             "It must be booked by email", "It is only for stays of four nights",
             "The receptionist gives the price and says breakfast is included.",
             "An extra bed costs two hundred thousand dong per night, and breakfast for him is included."),
            ("How will the family probably get to the hotel from the airport?",
             "By taxi", "By the hotel's free shuttle", "By the hotel's paid shuttle", "By bus",
             "The shuttle is not free for a three-night stay, so a taxi is cheaper.",
             "Then a taxi will probably be cheaper for us."),
        ],
    },
    {
        "part": 2,
        "speakers": [("Ha", "female"), ("Peter", "male")],
        "lines": [
            ("Ha", "Peter, did you read the director's email about the new working plan?"),
            ("Peter", "Yes, I did. From next month we can work from home two days a week. I think it's excellent "
             "news."),
            ("Ha", "Really? Why are you so keen on it?"),
            ("Peter", "Well, I spend about an hour and a half on the road every day. Working from home twice a week "
             "would give me three extra hours to spend with my kids."),
            ("Ha", "That makes sense. But I'm a bit worried. When half the team is at home, it's much harder to "
             "solve problems quickly. Last year, when we tried it during the flood season, simple questions took "
             "days to answer by email."),
            ("Peter", "That's true, but we have the new chat system now. It's much faster than email."),
            ("Ha", "Maybe. I'd also miss having lunch with everyone. For me, the office isn't only a place to work."),
            ("Peter", "I understand. What if we asked the manager to let our whole team choose the same office days? "
             "Then we'd all be together on, say, Tuesdays and Thursdays."),
            ("Ha", "Now that's a good compromise. Let's write to her this afternoon."),
        ],
        "questions": [
            ("What does the new plan allow staff to do?",
             "Work from home two days a week", "Start work later in the morning",
             "Choose their own lunch break", "Take extra days off in the flood season",
             "Peter explains the plan at the start.",
             "From next month we can work from home two days a week."),
            ("Why does Peter like the plan?",
             "He will have more time with his children", "He wants to save money on lunch",
             "He finds the office too noisy", "He prefers the new chat system",
             "Not travelling twice a week gives him three hours with his kids.",
             "would give me three extra hours to spend with my kids"),
            ("What problem does Ha remember from last year?",
             "Questions took a long time to answer", "The chat system often stopped working",
             "Many staff could not get to the office", "The team had too many meetings",
             "During the flood season simple questions took days by email.",
             "simple questions took days to answer by email"),
            ("What do the speakers decide to do?",
             "Ask the manager to give the team the same office days", "Work from home on Tuesdays and Thursdays",
             "Have lunch together once a week", "Refuse the new working plan",
             "Ha accepts Peter's idea and they will write to the manager.",
             "What if we asked the manager to let our whole team choose the same office days?"),
        ],
    },
    # Part 3: three talks or lectures, five questions each.
    {
        "part": 3,
        "speakers": [("Lecturer", "female")],
        "lines": [
            ("Lecturer", "Good morning, everyone. Today I'd like to talk about something many of you feel every "
             "summer: the urban heat island. This is the name scientists give to the way cities stay warmer than the "
             "countryside around them, especially at night."),
            ("Lecturer", "So why does this happen? The first reason is the materials we build with. Roads, car parks "
             "and dark roofs absorb sunlight during the day and then release that heat slowly after sunset. That's "
             "why a city street can still feel warm at midnight."),
            ("Lecturer", "The second reason is that cities have fewer trees and less open water. In the countryside, "
             "plants cool the air by releasing water through their leaves, a bit like sweating. When we replace "
             "fields with concrete, we lose this natural air conditioning."),
            ("Lecturer", "Third, cities produce their own heat. Every car engine and every air conditioner pushes "
             "warm air into the street. In fact, the more we use air conditioners to escape the heat, the hotter the "
             "streets outside become."),
            ("Lecturer", "Why does this matter? Hot nights are dangerous for health, because the body has no chance "
             "to recover from the heat of the day. Elderly people who live alone are most at risk, as they may not "
             "notice the danger or ask for help in time."),
            ("Lecturer", "Heat also costs money. When temperatures rise, electricity use climbs, and power cuts "
             "become more likely just when people need cooling the most."),
            ("Lecturer", "The good news is that there are practical solutions. One of the cheapest is the cool roof: "
             "a roof painted white or a light colour, which reflects sunlight instead of absorbing it. Buildings with "
             "cool roofs stay cooler inside, so families spend less on air conditioning."),
            ("Lecturer", "Trees are another answer, but they have to be planted in the right places. A tree in a "
             "distant park helps far less than a row of trees along a busy street, where people actually walk and "
             "wait for buses. And because trees take many years to grow, the planting needs to begin now, not when "
             "the problem is worse."),
            ("Lecturer", "Next week, we'll look at how some cities in Southeast Asia have started to include these "
             "ideas in their planning rules."),
        ],
        "questions": [
            ("What is the lecture mainly about?",
             "Why cities are warmer than the countryside and what can be done",
             "How air conditioners work", "How to plan parks in Southeast Asia",
             "Why summers are getting longer",
             "The lecturer defines the urban heat island, then gives causes, effects and solutions.",
             "the way cities stay warmer than the countryside around them"),
            ("Why do dark surfaces keep cities warm at night?",
             "They store the sun's heat and release it after sunset", "They stop the wind from blowing",
             "They reflect sunlight onto buildings", "They take heat from car engines",
             "Roads and dark roofs absorb sunlight by day and release it slowly.",
             "absorb sunlight during the day and then release that heat slowly after sunset"),
            ("Who does the lecturer say is most in danger on hot nights?",
             "Older people who live on their own", "Young children at school", "People who work outdoors",
             "Families without air conditioning",
             "Elderly people living alone may not notice the danger or ask for help.",
             "Elderly people who live alone are most at risk"),
            ("What is the main benefit of a cool roof?",
             "It keeps the building cooler and lowers cooling costs", "It collects rainwater for plants",
             "It produces electricity from sunlight", "It is easier to clean than a dark roof",
             "Cool roofs reflect sunlight, so homes need less air conditioning.",
             "Buildings with cool roofs stay cooler inside, so families spend less on air conditioning."),
            ("What does the lecturer say about planting trees?",
             "They should line busy streets, and planting should start soon",
             "Parks far from the centre are the best places for them",
             "They are less useful than cool roofs", "They grow too slowly to be worth planting",
             "Trees help most where people walk, and they take years to grow.",
             "a row of trees along a busy street"),
        ],
    },
    {
        "part": 3,
        "speakers": [("Host", "male"), ("Ms Kim", "female")],
        "lines": [
            ("Host", "Welcome back to Weekend Talk. My guest today is Ms Kim, who runs a library on wheels in the "
             "Mekong Delta. Ms Kim, how did it all begin?"),
            ("Ms Kim", "Well, I was a primary school teacher for twenty years, and I noticed that many of my pupils "
             "had no books at home at all. So, four years ago, a few friends and I collected about three hundred "
             "books, put them in an old minibus and drove to the nearest village."),
            ("Host", "And how big is the library now?"),
            ("Ms Kim", "We have just over five thousand books, and the bus visits twelve villages, each one every two "
             "weeks. When we arrive, the children choose books to take home, and we also run reading games, because "
             "we want reading to feel like play, not homework."),
            ("Host", "Do the children really read the books they take home?"),
            ("Ms Kim", "Most of them do. Some return their books with drawings of the stories inside, and we keep "
             "those drawings in a folder on the bus. Honestly, they are my favourite part of the job."),
            ("Host", "That sounds wonderful. What has been the biggest difficulty?"),
            ("Ms Kim", "Honestly, the roads. In the rainy season some village roads turn to mud, and the bus simply "
             "can't get through. On those days we carry boxes of books by boat instead, which takes much longer."),
            ("Host", "And how do you pay for everything, the fuel and the repairs?"),
            ("Ms Kim", "At first we paid ourselves, which wasn't sustainable. Now three local businesses cover the "
             "cost of fuel, and in return we paint their names on the side of the bus. Parents often tell us they "
             "choose those shops because of the library."),
            ("Host", "What are your plans for the future?"),
            ("Ms Kim", "We'd like to train teenagers from the villages as volunteer readers. Older children reading "
             "to younger ones is the best way to make a library belong to the community. We'll start with ten "
             "volunteers in September."),
        ],
        "questions": [
            ("Why did Ms Kim start the library?",
             "Many of her pupils had no books at home", "She wanted to use her old minibus",
             "Her school library had closed", "The villagers asked her for help",
             "As a teacher she saw that her pupils had no books at home.",
             "many of my pupils had no books at home at all"),
            ("How often does the bus visit each village?",
             "Every two weeks", "Every week", "Every month", "Only in the dry season",
             "Twelve villages are visited, each one every two weeks.",
             "each one every two weeks"),
            ("What happens when the village roads are muddy?",
             "The books are taken by boat", "The visits are cancelled", "The children come to the town",
             "The bus uses another road",
             "When the bus cannot get through, the team carries the books by boat.",
             "we carry boxes of books by boat instead"),
            ("How is the fuel paid for now?",
             "Local businesses pay in return for advertising", "Parents pay a small fee",
             "Ms Kim and her friends pay", "The government pays",
             "Three businesses pay for fuel and their names are painted on the bus.",
             "Now three local businesses cover the cost of fuel, and in return we paint their names on the side "
             "of the bus."),
            ("What will Ms Kim start in September?",
             "Training teenagers to read to younger children", "A second library bus",
             "Visits to more villages", "A library building in the town",
             "The plan is to train village teenagers as volunteer readers.",
             "We'll start with ten volunteers in September."),
        ],
    },
    {
        "part": 3,
        "speakers": [("Lecturer", "male")],
        "lines": [
            ("Lecturer", "Thank you for coming. Exams are only a month away, so this afternoon I want to talk about a "
             "tool most students ignore when they prepare: sleep."),
            ("Lecturer", "Many of you probably believe that the more hours you study, the more you'll remember. So, "
             "the night before an exam, you stay up until three in the morning reading your notes. Unfortunately, "
             "the research suggests this is one of the least effective ways to learn."),
            ("Lecturer", "Here's why. When you learn something new, the memory is fragile at first. It's during "
             "sleep, especially deep sleep early in the night, that the brain replays what you learned and moves it "
             "into long-term storage. Without enough sleep, much of that day's learning simply fades."),
            ("Lecturer", "In a typical experiment, two groups of students learn the same list of words in the "
             "evening. One group sleeps normally; the other stays awake. The next day, the group that slept "
             "remembers clearly more, even though both groups spent exactly the same time studying."),
            ("Lecturer", "So what does this mean for you in practice? First, spread your studying over several days. "
             "Shorter sessions with sleep in between work better than one long session, because each night gives "
             "your brain a chance to store what you've covered."),
            ("Lecturer", "Second, use the hour before bed for a quick review rather than new material. Going over key "
             "points just before sleeping seems to help the brain decide what is worth keeping."),
            ("Lecturer", "Third, if you feel sleepy during the day, a short nap of about twenty minutes can refresh "
             "your attention. Longer naps, though, can leave you feeling heavy and make it harder to sleep at night."),
            ("Lecturer", "Finally, a word about the night before the exam. You won't learn a whole subject in one "
             "evening, so protect your sleep. A rested mind recalls information faster and makes fewer careless "
             "mistakes."),
        ],
        "questions": [
            ("What is the speaker's main purpose?",
             "To show students how sleep can help them learn", "To explain how to fall asleep faster",
             "To describe different kinds of exams", "To warn students about using phones at night",
             "He introduces sleep as a study tool and gives advice on it.",
             "I want to talk about a tool most students ignore when they prepare: sleep."),
            ("According to the speaker, what happens during deep sleep?",
             "The brain replays new learning and stores it", "The brain forgets unimportant words",
             "The body recovers from exercise", "Students dream about their exams",
             "Deep sleep moves the day's learning into long-term storage.",
             "the brain replays what you learned and moves it into long-term storage"),
            ("What did the experiment show?",
             "Students who slept after learning remembered more", "Students who studied longer remembered more",
             "Both groups remembered the same number of words", "People learn better in the evening",
             "Both groups studied for the same time, but the group that slept remembered more.",
             "the group that slept remembers clearly more"),
            ("What does the speaker recommend for the hour before bed?",
             "Reviewing the main points", "Learning new material", "Taking a short nap", "Doing some exercise",
             "He suggests a quick review rather than new material.",
             "use the hour before bed for a quick review rather than new material"),
            ("What does the speaker say about long naps?",
             "They can make it harder to sleep at night", "They are better than short naps",
             "They improve attention for several hours", "They should be taken just before an exam",
             "Only short naps of about twenty minutes are recommended.",
             "make it harder to sleep at night"),
        ],
    },
]

READING_1 = [
    {
        "title": "Fixing Things Together",
        "text": """On the first Sunday of every month, a small community hall in Ha Noi's Dong Da district fills with an unusual mix of sounds: the buzz of a sewing machine, the click of screwdrivers and plenty of laughter. People arrive carrying broken fans, rice cookers, torn jackets and bicycles with flat tyres. They are not here to buy anything new. They are here for the Repair Cafe, where volunteers fix broken things for free.

The cafe was started three years ago by Mr Hung, a retired engineer who could not bear to see his neighbours throw away items that needed only a small repair. 'Most things don't really die,' he says. 'They just need someone who knows where to look.' The idea of repair cafes first appeared in the Netherlands more than a decade ago, and it has since spread to thousands of towns around the world. Mr Hung read about it online and decided to try it in his own neighbourhood.

There is one important rule: owners must stay with their item while it is being repaired. This is not because the volunteers are worried about theft. Instead, the cafe aims to teach people how to look after their belongings. 'If you watch me change a fuse once, next time you can do it yourself,' explains Thu, a university student who volunteers at the electronics table. Many visitors who first came with a broken item now return as volunteers themselves.

Not every repair is successful. Some modern devices are designed in a way that makes them very difficult to open, and spare parts can be expensive or impossible to find. Volunteers estimate that they manage to fix about two out of every three items brought in. When something cannot be saved, they explain why and suggest where it can be recycled.

For many regular visitors, however, the repairs are only part of the attraction. While they wait, people drink tea, share snacks and chat with neighbours they had never met before. An elderly woman who brings her old radio almost every month admits that it rarely needs fixing. 'I come for the company,' she says with a smile.

The organisers believe the cafe sends a wider message. In a world where it is often cheaper to replace than to repair, they want to show that fixing things saves money, reduces waste and builds stronger communities. Next year, Mr Hung hopes to open a second cafe on the other side of the city, and he is already training a new team of volunteers to run it.""",
        "questions": [
            ("What is the passage mainly about?",
             "A monthly event where volunteers repair people's broken things",
             "A shop that sells second-hand electrical goods", "A training course for young engineers",
             "A campaign to recycle old devices",
             "The first paragraph introduces the Repair Cafe and what happens there.",
             "They are here for the Repair Cafe, where volunteers fix broken things for free."),
            ("Why did Mr Hung start the Repair Cafe?",
             "He did not like seeing neighbours throw away things that were easy to fix",
             "He wanted to earn money after he retired", "He had worked at a repair cafe in the Netherlands",
             "His neighbours asked him to teach engineering",
             "Paragraph 2 gives his reason.",
             "could not bear to see his neighbours throw away items that needed only a small repair"),
            ("According to paragraph 2, where did the idea of repair cafes begin?",
             "In the Netherlands", "In Ha Noi", "In many towns at the same time", "At a university",
             "The idea first appeared in the Netherlands and then spread.",
             "The idea of repair cafes first appeared in the Netherlands more than a decade ago"),
            ("Why must owners stay with their items?",
             "So that they learn how to take care of their things", "Because items might be stolen",
             "Because they have to pay before they leave", "Because there is no space to store the items",
             "The rule is not about theft; it is about teaching people.",
             "the cafe aims to teach people how to look after their belongings"),
            ("The word 'belongings' in paragraph 3 is closest in meaning to",
             "possessions", "relatives", "neighbours", "habits",
             "Belongings are the things a person owns.",
             "how to look after their belongings"),
            ("What can be inferred about some visitors?",
             "They later help other people with repairs", "They never come back after their first visit",
             "They prefer to buy new devices", "They pay the volunteers privately",
             "Some people who came with a broken item now volunteer.",
             "Many visitors who first came with a broken item now return as volunteers themselves."),
            ("According to paragraph 4, why are some items hard to repair?",
             "Some are difficult to open and their parts are hard to find",
             "The volunteers do not have enough time", "The owners bring the wrong tools",
             "The cafe does not accept electronic items",
             "Modern devices can be hard to open, and spare parts may be expensive or unavailable.",
             "Some modern devices are designed in a way that makes them very difficult to open"),
            ("About what share of the items do the volunteers manage to fix?",
             "Two in three", "One in three", "Half", "Almost all",
             "The volunteers' own estimate is given in paragraph 4.",
             "they manage to fix about two out of every three items brought in"),
            ("Why does the elderly woman come to the cafe almost every month?",
             "She enjoys being with other people there", "Her radio breaks very often",
             "She volunteers at the electronics table", "She sells snacks to visitors",
             "Her radio rarely needs fixing; she comes for the company.",
             "'I come for the company,' she says with a smile."),
            ("The word 'it' in the last paragraph refers to",
             "a second cafe", "the city", "the first cafe", "a new team",
             "Mr Hung is training volunteers to run the second cafe.",
             "he is already training a new team of volunteers to run it"),
        ],
    },
    {
        "title": "Green Walls Against the Sea",
        "text": """Along the coast of southern Vietnam, a narrow strip of forest stands between the sea and thousands of farms and homes. These are mangroves: trees that can grow in salty water, with roots that rise above the mud like the legs of a table. For centuries, coastal communities have depended on them for fish, crabs and firewood. Today, scientists increasingly see them as something more valuable still: a natural defence against storms and rising seas.

The secret lies in those tangled roots. When waves enter a mangrove forest, they lose energy as they pass between thousands of roots and trunks. Studies in several countries have found that even a belt of mangroves a few hundred metres wide can greatly reduce the height of waves before they reach the land behind it. The roots also trap mud carried by the water, so over time the forest floor can rise, helping the coast keep pace with the sea.

Mangroves are valuable in other ways too. Many fish and shellfish spend the early part of their lives among the roots, where they are protected from larger predators. This makes the forests important nurseries for the fishing industry far beyond the coast itself. In addition, mangrove soils store large amounts of carbon, which means that protecting them helps to slow climate change.

Despite these benefits, large areas of mangrove forest across Southeast Asia were cleared during the second half of the twentieth century. Some were destroyed by war, while many others were cut down to make room for shrimp ponds, which promised quick profits. In many places, the profits did not last: disease spread through the crowded ponds, and coastlines without trees began to wash away.

In recent decades, governments and local groups across the region, including in Vietnam, have planted millions of young mangrove trees. The results, however, have been mixed. Experts point out that planting is not simply a matter of putting seedlings in the mud. If the wrong species is chosen, or trees are planted too low on the shore where the water is too deep, most of them die within a year. Projects are far more successful when they first restore the natural flow of water and then let young trees spread on their own.

Perhaps the most important factor is the involvement of local people. Where families are allowed to collect crabs and honey from a healthy forest, they have a strong reason to protect it. Where they are simply told to keep out, illegal cutting often continues. The lesson from the coast is clear: a forest is most likely to survive when the people who live beside it also benefit from it.""",
        "questions": [
            ("Which of the following best states the main idea of the passage?",
             "Mangroves protect coasts and bring other benefits, but restoring them needs care",
             "Mangroves are difficult to grow in salty water",
             "Shrimp farming is the most profitable business in Southeast Asia",
             "Coastal communities should move away from the sea",
             "The passage moves from the value of mangroves to how they were lost and how to restore them.",
             "a natural defence against storms and rising seas"),
            ("According to paragraph 2, how do mangroves reduce the power of waves?",
             "Waves lose energy as they move through roots and trunks", "Their leaves block the wind",
             "They make the water shallower by drinking it", "They push waves back out to sea",
             "The roots and trunks take energy from the waves.",
             "they lose energy as they pass between thousands of roots and trunks"),
            ("The word 'tangled' in paragraph 2 is closest in meaning to",
             "twisted together", "very long", "recently grown", "easily broken",
             "Roots that grow into each other are tangled.",
             "The secret lies in those tangled roots."),
            ("Why are mangrove forests described as 'nurseries'?",
             "Young fish and shellfish grow up safely there", "People grow young trees there to sell",
             "Schools take children there on trips", "They are planted near hospitals",
             "Fish and shellfish spend their early lives among the roots.",
             "Many fish and shellfish spend the early part of their lives among the roots"),
            ("According to paragraph 3, protecting mangrove soils can help to",
             "slow climate change", "raise the price of fish", "stop disease in shrimp ponds",
             "make sea water less salty",
             "The soils store carbon.",
             "protecting them helps to slow climate change"),
            ("Why were many mangrove forests cut down?",
             "To make room for shrimp ponds", "To build roads along the coast",
             "To use the wood for houses", "To stop the spread of disease",
             "Paragraph 4 names war and, more often, shrimp ponds.",
             "many others were cut down to make room for shrimp ponds"),
            ("What happened in many places after the forests were cleared?",
             "The coast began to wash away", "Shrimp farms made lasting profits",
             "More mangroves grew back naturally", "Fishing improved",
             "Disease hit the ponds and treeless coasts washed away.",
             "coastlines without trees began to wash away"),
            ("According to paragraph 5, why do many replanting projects fail?",
             "The wrong species or the wrong place on the shore is chosen", "Young trees are eaten by crabs",
             "There is not enough money for seedlings", "Local people pull up the young trees",
             "Wrong species or trees planted too low on the shore die within a year.",
             "If the wrong species is chosen, or trees are planted too low on the shore"),
            ("The word 'it' in the last paragraph refers to",
             "a healthy forest", "honey", "the coast", "illegal cutting",
             "Families protect the forest they collect crabs and honey from.",
             "they have a strong reason to protect it"),
            ("What does the writer suggest is the key to protecting mangroves?",
             "Making sure local people benefit from the forest", "Keeping local people out of the forest",
             "Planting as many trees as possible", "Building walls along the coast",
             "The last sentence states the lesson.",
             "a forest is most likely to survive when the people who live beside it also benefit from it"),
        ],
    },
    {
        "title": "Why We Put Things Off",
        "text": """Almost everyone has done it: the report is due tomorrow, yet you find yourself cleaning your desk, answering messages or watching just one more video. For a long time, procrastination was seen as a simple matter of laziness or poor time management. The usual advice was to buy a better planner, set stricter deadlines and try harder. Yet for many people, these solutions do not work, and recent research suggests why.

According to a growing number of psychologists, procrastination is less about time than about feelings. When a task makes us feel anxious, bored or unsure of ourselves, our brain looks for a quick way to feel better. Putting the task off provides exactly that: an immediate sense of relief. The problem is that the relief is temporary, while the task remains. Later, when the deadline comes closer, the stress returns, often stronger than before.

Seen in this way, procrastination is a strategy for managing emotions, even if it is a poor one. This explains why intelligent, hard-working people are not immune to it. In fact, people who set very high standards for themselves may be especially likely to delay starting, because the fear of producing imperfect work makes the first step feel threatening.

If the cause is emotional, the solution must be emotional too. One approach that researchers recommend is to make the first step so small that it no longer feels frightening. Instead of 'write the report', the task becomes 'open the file and write one sentence'. Once people begin, they often find that the task is less unpleasant than they had imagined, and they continue working.

Another surprising strategy is self-forgiveness. In one well-known study, students who forgave themselves for putting off revision before a first exam procrastinated less before the next one. Blaming yourself, it seems, only adds to the negative feelings that caused the delay in the first place, making the cycle more likely to repeat.

Finally, it helps to think about the person you will be in the future. People tend to imagine their future selves almost as strangers, which makes it easy to leave them with unpleasant tasks. Picturing how you will feel tomorrow morning, tired and rushed or relieved and prepared, can make the cost of delay feel real today.

None of this means that planners and deadlines are useless. But they work best when they are combined with an honest understanding of why we avoid certain tasks. Procrastination, after all, is not a character flaw to be punished. It is a habit that can be changed.""",
        "questions": [
            ("How was procrastination traditionally explained?",
             "As laziness or poor time management", "As a way of managing strong feelings",
             "As a problem of intelligent people", "As something that cannot be changed",
             "The first paragraph gives the old view.",
             "procrastination was seen as a simple matter of laziness or poor time management"),
            ("According to paragraph 2, why do people put tasks off?",
             "To get a quick feeling of relief", "To have more time to plan",
             "Because the deadline is still far away", "Because they enjoy working under pressure",
             "Delaying a task that makes us anxious brings immediate relief.",
             "Putting the task off provides exactly that: an immediate sense of relief."),
            ("The word 'temporary' in paragraph 2 is closest in meaning to",
             "short-lasting", "strong", "unexpected", "pleasant",
             "The relief does not last, while the task remains.",
             "The problem is that the relief is temporary, while the task remains."),
            ("Why might people with very high standards be especially likely to procrastinate?",
             "They are afraid their work will not be perfect", "They have too many tasks",
             "They do not care about deadlines", "They prefer to work at night",
             "The fear of imperfect work makes starting feel threatening.",
             "the fear of producing imperfect work makes the first step feel threatening"),
            ("The phrase 'immune to' in paragraph 3 is closest in meaning to",
             "protected from", "interested in", "responsible for", "worried about",
             "Not immune to it means it can still happen to them.",
             "This explains why intelligent, hard-working people are not immune to it."),
            ("What does the example 'open the file and write one sentence' show?",
             "Making the first step very small", "Setting a strict deadline",
             "Asking someone else for help", "Rewarding yourself after work",
             "It turns a big task into a first step too small to be frightening.",
             "make the first step so small that it no longer feels frightening"),
            ("What did the study of students find?",
             "Students who forgave themselves procrastinated less later",
             "Students who blamed themselves studied harder", "Students who planned carefully got higher marks",
             "Students procrastinated more before the second exam",
             "Self-forgiveness after the first exam meant less delay before the next one.",
             "students who forgave themselves for putting off revision before a first exam procrastinated less "
             "before the next one"),
            ("According to paragraph 6, why is it easy to leave unpleasant tasks for later?",
             "People see their future selves almost as strangers", "People forget their deadlines",
             "People have more energy in the morning", "People prefer to work in groups",
             "If your future self feels like a stranger, leaving them the task is easy.",
             "People tend to imagine their future selves almost as strangers"),
            ("What is the writer's view of planners and deadlines?",
             "They help when combined with understanding why we avoid tasks", "They are completely useless",
             "They are the only real solution", "They make procrastination worse",
             "The last paragraph says they work best together with an honest understanding.",
             "they work best when they are combined with an honest understanding of why we avoid certain tasks"),
            ("What is the main purpose of the passage?",
             "To explain procrastination as an emotional habit and how to change it",
             "To criticise people who procrastinate", "To advertise a new kind of planner",
             "To report the results of one exam",
             "The passage replaces the old view with an emotional one and gives strategies.",
             "It is a habit that can be changed."),
        ],
    },
    {
        "title": "The First Bowl",
        "text": """The alarm had not yet rung when Ngan heard the scrape of a stool in the kitchen below. It was half past three. Through the thin wall she could hear her grandmother moving with the slow certainty of someone who had done the same thing every morning for forty years: the lid of the big pot, the hiss of the gas, the knife against the board.

Ngan had been back in Hue for only two days. After five years in Melbourne, her own childhood bedroom felt borrowed, as if she were a guest who had stayed a little too long. Her suitcase was still open on the floor. She had told her friends she was coming home; now she was no longer sure the word fitted.

She went downstairs. Her grandmother did not look up. 'You'll be tired later,' was all she said, and she pushed a basket of herbs across the table. Ngan began picking the leaves from the stems, the way she had as a girl, but her fingers had forgotten the rhythm. Her grandmother watched for a moment, then took a handful and showed her once, without a word, how to twist the stem so the leaves came away whole.

By five, the street outside had begun to wake. A motorbike coughed into life; somewhere a radio played the morning news. They carried the pot to the stall on the corner, and the first customers arrived as if they had been waiting in the dark: a cyclo driver, two nurses finishing the night shift, a schoolboy with his shirt buttoned wrongly. Her grandmother greeted each of them by name and asked after their families. With Ngan she had exchanged perhaps twenty words.

It hurt more than Ngan expected. In Melbourne she had imagined this return many times: the tears, the questions, the long conversations. Instead there was only work, and the steam rising between them like a curtain.

Then, just before the sun came over the rooftops, her grandmother did something strange. She filled a bowl more carefully than any other, adding extra slices of beef and the softest piece of pork, and set it in front of the empty stool beside the pot. When Ngan reached to take it to a customer, her grandmother stopped her hand.

'Not that one,' she said. 'The first bowl is never sold.'

Ngan remembered then. When she was small, the first bowl had always gone to her grandfather, who used to sit on that same stool reading the newspaper aloud to anyone who would listen. After he died, she had assumed the habit had died with him.

'Who is it for now?' she asked.

Her grandmother wiped her hands on her apron and, for the first time that morning, looked straight at her. 'Sit down,' she said. 'It's getting cold.'

Ngan sat. The soup was too hot, and her eyes filled, and she told herself it was the chilli.""",
        "questions": [
            ("At what time did Ngan hear her grandmother in the kitchen?",
             "At half past three", "At five o'clock", "When her alarm rang", "Just before sunrise",
             "The second sentence gives the time.",
             "It was half past three."),
            ("The phrase 'slow certainty' in paragraph 1 suggests that the grandmother",
             "knew her morning routine perfectly", "was ill and moved with difficulty",
             "was not sure what to do first", "was trying not to wake Ngan",
             "She had done the same things every morning for forty years.",
             "moving with the slow certainty of someone who had done the same thing every morning for forty "
             "years"),
            ("How did Ngan feel in Hue at first?",
             "Like a guest who did not quite belong", "Completely at home",
             "Angry with her grandmother", "Excited to see her friends",
             "Her old bedroom felt borrowed, and 'home' no longer seemed the right word.",
             "her own childhood bedroom felt borrowed, as if she were a guest who had stayed a little too long"),
            ("What does the grandmother do when Ngan has trouble with the herbs?",
             "She shows her the right way without speaking", "She tells her to go back to bed",
             "She laughs at her mistakes", "She takes the job away from her",
             "She demonstrates once, without a word.",
             "showed her once, without a word, how to twist the stem so the leaves came away whole"),
            ("The word 'rhythm' in paragraph 3 is closest in meaning to",
             "regular pattern of movement", "song", "strength", "speed limit",
             "Her fingers no longer knew the regular movement of the job.",
             "her fingers had forgotten the rhythm"),
            ("What does paragraph 4 show about the grandmother?",
             "She knows her customers well and cares about them", "She only serves her regular customers",
             "She is too busy to talk to anyone", "She prefers her customers to Ngan",
             "She greets each customer by name and asks about their families.",
             "Her grandmother greeted each of them by name and asked after their families."),
            ("Why was Ngan hurt?",
             "Her grandmother had hardly spoken to her", "The customers ignored her",
             "She burned herself on the pot", "Her friends did not visit her",
             "The grandmother talked warmly to customers but barely to Ngan.",
             "With Ngan she had exchanged perhaps twenty words."),
            ("In paragraph 5, the steam is compared to a curtain because it",
             "seemed to separate Ngan and her grandmother", "kept the food warm",
             "hid the stall from customers", "showed that the soup was ready",
             "A curtain hangs between people; the steam stands for the distance between them.",
             "the steam rising between them like a curtain"),
            ("Who used to receive the first bowl of the day?",
             "Ngan's grandfather", "The first customer", "The cyclo driver", "The grandmother herself",
             "Ngan remembers the habit from her childhood.",
             "the first bowl had always gone to her grandfather"),
            ("What is suggested at the end of the story?",
             "The grandmother shows her love by giving Ngan the first bowl",
             "The grandmother wants Ngan to work at the stall", "Ngan does not like spicy food",
             "Ngan's grandfather is coming back",
             "The bowl kept for the person she loves most is now given to Ngan.",
             "'Sit down,' she said. 'It's getting cold.'"),
        ],
    },
]

WRITING_1 = {
    "task1": {
        "context": "You have recently joined the English club at your university. Your friend Mark, who lives in "
                   "Australia, has sent you an email. Read part of his email below.",
        "source": "I was really happy to hear that you've joined an English club! I'd love to know more about it. "
                  "How often does the club meet, and what do you usually do there? Which activity have you enjoyed "
                  "most so far?\n\nBy the way, I'm thinking of starting a Vietnamese language club at my college "
                  "next term, but I'm not sure how to make people come regularly. Have you got any advice?\n\nWrite "
                  "back soon!",
        "prompt": "Write an email to reply to Mark. You should write at least 120 words. You do not need to include "
                  "your name or addresses.",
        "minWords": 120,
    },
    "task2": {
        "context": "Read the following text from an article about online learning.",
        "source": "Online courses now allow anyone with an internet connection to study with top teachers without "
                  "leaving home. Some people believe that, in the future, traditional classrooms will no longer be "
                  "necessary.",
        "prompt": "Write an essay to an educated reader to discuss the advantages and disadvantages of online "
                  "learning, and say whether you think it can replace learning in a classroom. Include reasons and "
                  "any relevant examples to support your answer. You should write at least 250 words.",
        "minWords": 250,
    },
}

SPEAKING_1 = {
    "part1": [
        {"topic": "your free time", "questions": [
            "What do you usually do in your free time?",
            "Do you prefer spending your free time alone or with other people? Why?",
            "Is there a new hobby you would like to try in the future?",
        ]},
        {"topic": "shopping", "questions": [
            "How often do you go shopping?",
            "Do you prefer shopping online or in shops? Why?",
            "What was the last thing you bought for someone else?",
        ]},
    ],
    "part2": {
        "situation": "A group of friends is planning a weekend trip to celebrate the end of the school year. "
                     "Three places have been suggested.",
        "options": [
            "camping in a national park",
            "visiting a big city with museums and shopping centres",
            "staying at a beach resort",
        ],
        "question": "Which do you think is the best choice? Explain why, and say why you did not choose the other "
                    "two.",
    },
    "part3": {
        "topic": "Learning a foreign language is easier for children than for adults.",
        "ideas": ["the way young brains develop", "time to practise", "fear of making mistakes"],
        "followUps": [
            "At what age do you think children should start learning a foreign language? Why?",
            "Should language lessons focus more on speaking or on grammar? Why?",
            "Do you think translation apps will make learning foreign languages unnecessary in the future?",
        ],
    },
}

TESTS = [
    {"id": "vstep-1", "title": "Practice test 1", "listening": LISTENING_1, "reading": READING_1,
     "writing": WRITING_1, "speaking": SPEAKING_1},
]

# ---------------------------------------------------------------- checks and output

# Recordings and questions per recording in each listening part, and the reading shape, as the format sets them.
PARTS = {1: (8, 1), 2: (3, 4), 3: (3, 5)}
PASSAGES, PASSAGE_QUESTIONS = 4, 10
WORDS = re.compile(r"[A-Za-z0-9]+(?:'[A-Za-z]+)*")


def count(text):
    return len(WORDS.findall(text))


def question(qid, raw, where, in_line):
    prompt, right, *wrong, explanation, evidence = raw
    if len(wrong) != 3:
        raise SystemExit(f"{qid}: needs one right and three wrong options")
    options = [right, *wrong]
    if len(set(options)) != 4:
        raise SystemExit(f"{qid}: options repeat")
    if not in_line(evidence):
        raise SystemExit(f"{qid}: the evidence is not found exactly in {where}: {evidence!r}")
    # The same shuffle every run, so the file only changes when the content does.
    order = sorted(range(4), key=lambda i: hashlib.sha256(f"{qid}:{i}".encode()).hexdigest())
    return {
        "id": qid,
        "type": "choice",
        "prompt": prompt,
        "options": [options[i] for i in order],
        "answers": [right],
        "explanation": explanation,
        "evidence": evidence,
    }


def build(test):
    tid = test["id"]
    n = tid.split("-")[1]
    listening, number = [], 0
    for part, (recordings, per) in PARTS.items():
        items = [r for r in test["listening"] if r["part"] == part]
        if len(items) != recordings:
            raise SystemExit(f"{tid}: listening part {part} needs {recordings} recordings")
        for i, item in enumerate(items, 1):
            rid = f"v{n}-p{part}-{i}"
            names = [name for name, _ in item["speakers"]]
            spoken = list(dict.fromkeys(name for name, _ in item["lines"]))
            if sorted(names) != sorted(spoken):
                raise SystemExit(f"{rid}: the speakers must be exactly the people in the lines")
            words = sum(count(text) for _, text in item["lines"])
            low, high = {1: (25, 90), 2: (180, 340), 3: (280, 480)}[part]
            if not low <= words <= high:
                raise SystemExit(f"{rid}: {words} words; part {part} recordings have {low}-{high}")
            if len(item["questions"]) != per:
                raise SystemExit(f"{rid}: needs {per} questions")
            lines = [{"speaker": name, "text": text} for name, text in item["lines"]]
            questions = []
            for raw in item["questions"]:
                number += 1
                quote = raw[-1]
                found = [line for line in lines if quote in line["text"]]
                questions.append(question(f"v{n}-l{number:02}", raw, rid, lambda _q, f=found: len(f) == 1))
            listening.append({
                "id": rid,
                "part": part,
                "speakers": [{"name": name, "gender": gender} for name, gender in item["speakers"]],
                "lines": lines,
                "questions": questions,
            })
    if len(test["reading"]) != PASSAGES:
        raise SystemExit(f"{tid}: needs {PASSAGES} reading passages")
    reading, number = [], 0
    for i, passage in enumerate(test["reading"], 1):
        pid = f"v{n}-r{i}"
        words = count(passage["text"])
        if not 400 <= words <= 560:
            raise SystemExit(f"{pid}: {words} words; a passage has about 400-550")
        if len(passage["questions"]) != PASSAGE_QUESTIONS:
            raise SystemExit(f"{pid}: needs {PASSAGE_QUESTIONS} questions")
        questions = []
        for raw in passage["questions"]:
            number += 1
            questions.append(question(f"v{n}-r{number:02}", raw, pid, lambda q, t=passage["text"]: q in t))
        reading.append({"id": pid, "title": passage["title"], "text": passage["text"], "questions": questions})
    writing = test["writing"]
    for key, least in (("task1", 120), ("task2", 250)):
        if writing[key]["minWords"] != least:
            raise SystemExit(f"{tid}: writing {key} asks for at least {least} words")
    speaking = test["speaking"]
    if len(speaking["part1"]) != 2 or any(len(t["questions"]) != 3 for t in speaking["part1"]):
        raise SystemExit(f"{tid}: speaking part 1 has two topics of three questions")
    if len(speaking["part2"]["options"]) != 3:
        raise SystemExit(f"{tid}: speaking part 2 gives three options")
    return {"id": tid, "title": test["title"], "listening": listening, "reading": reading,
            "writing": writing, "speaking": speaking}


out = [build(test) for test in TESTS]
path = pathlib.Path(__file__).resolve().parent.parent / "src" / "data" / "vstep.json"
path.write_text(json.dumps(out, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
for test in out:
    print(test["id"], "listening", sum(len(r["questions"]) for r in test["listening"]),
          "reading", sum(len(p["questions"]) for p in test["reading"]),
          "passage words", [count(p["text"]) for p in test["reading"]])
