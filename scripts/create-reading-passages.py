"""Writes src/data/reading.json: the six earlier passages (r1-r6) plus passages written for EnglishUp
on 2026-11-11 so that every level from A1 to C2 has 50 reading lessons.

Format, one passage after another:
    ## Title | topic code
    Paragraph text (blank lines separate paragraphs)
    ? c | question | *right option | wrong option | wrong option | wrong option | explanation | evidence
Each passage has 150-350 words and exactly five multiple-choice questions (since 2026-11-25; the short-answer and
True/False/Not Given items were rewritten as four-option questions), every question has exactly four different
options (their order in the JSON is shuffled by a hash), and every evidence must be an exact part of the passage;
the app marks the sentence holding it after the learner checks. Each passage's Vietnamese translation, shown after
checking, comes from scripts/content/reading-vi.jsonl ({"id", "translation"} per line, same paragraphs as the
passage). The script refuses a passage otherwise. Run: python scripts/create-reading-passages.py
"""
import hashlib
import json
import pathlib
import re

TOPICS = {
    "DL": "Daily life", "TR": "Travel", "WK": "Work", "FD": "Food", "HE": "Health", "TE": "Technology",
    "EN": "Environment", "ED": "Education", "SH": "Shopping", "CO": "Communication", "PF": "People and family",
    "HS": "Hobbies and sport", "TP": "Transport", "NW": "Nature and weather", "HF": "Home and furniture",
    "PT": "Places in town", "MS": "Money and shopping", "AN": "Animals",
}
TFNG = {"T": "True", "F": "False", "N": "Not Given"}
LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"]
TRANSLATIONS = pathlib.Path(__file__).resolve().parent / "content" / "reading-vi.jsonl"

PASSAGES = {}

PASSAGES["A1"] = """
## My new neighbours | PF
A new family moved into the house next to mine last week. Their name is Tran. There is a father, a mother and a little girl. The girl's name is An, and she is seven years old.

On Saturday, I went to their house with my mother. We took a cake and some flowers. Mrs. Tran was very happy. She made tea for us, and we sat in the garden. Their garden is small, but it has many flowers and a big mango tree.

An showed me her room. It is pink, and there are many books on the shelves. She likes animals, and she has a small brown rabbit. Its name is Coco. An says Coco eats carrots and apples every day.

Next week, An is going to start at my school. I am going to walk with her in the morning, because she does not know the way yet. I think we will be good friends.
? c | How old is An? | *Seven | Six | Eight | Nine | The passage gives her age. | she is seven years old.
? c | When did the narrator visit the Tran family? | *On Saturday | On Sunday | On Monday | On Friday | The narrator went to the Tran family's house on Saturday. | On Saturday, I went to their house with my mother.
? c | What is the name of An's rabbit? | *Coco | Lulu | Bobo | Kiki | The text says An's small brown rabbit is named Coco. | Its name is Coco.
? c | What kind of tree is in the Trans' garden? | *A big mango tree | A small apple tree | A big banana tree | A tall orange tree | The Trans' small garden has many flowers and a big mango tree. | it has many flowers and a big mango tree.
? c | Why will the narrator walk with An? | *She does not know the way yet | She is afraid of dogs | Her mother is busy | Her bike is broken | The last paragraph explains. | because she does not know the way yet.

## A day at the zoo | AN
Last Sunday, my family went to the city zoo. We went by bus, and the trip took forty minutes. The zoo opens at eight o'clock, and we arrived at nine.

First, we saw the elephants. There are three elephants at the zoo: a mother, a father and a baby. The baby elephant was very funny. It played with water and made everyone laugh. Then we saw the monkeys. They jumped from tree to tree and ate bananas.

At twelve o'clock, we had lunch near the lake. My mother made rice, chicken and vegetables. After lunch, my little brother wanted to see the lions. The lions were sleeping in the sun, so we did not see them move.

In the afternoon, we visited the bird house. There were many beautiful birds with red, green and yellow feathers. My favourite was a big blue parrot. It could say "hello"!

We went home at four o'clock. We were tired, but we were very happy.
? c | How long did the bus trip take? | *forty minutes | twenty minutes | thirty minutes | sixty minutes | The bus trip from home to the zoo took forty minutes. | the trip took forty minutes.
? c | How many elephants are there at the zoo? | *Three | Two | Four | Five | The passage counts them. | There are three elephants at the zoo
? c | What were the lions doing? | *They were sleeping in the sun. | They were jumping from trees. | They were playing with water. | They were eating some bananas. | The lions were sleeping in the sun and did not move. | The lions were sleeping in the sun
? c | What was the narrator's favourite bird? | *A big blue parrot | A small red bird | A yellow duck | A small white bird | The narrator says so. | My favourite was a big blue parrot.
? c | Where did the family have lunch? | *Near the lake | Near the lions | Inside the bus | In the bird house | At twelve o'clock, the family had lunch near the lake. | we had lunch near the lake.

## The school canteen | ED
My school has a big canteen. It is on the ground floor, next to the sports hall. More than three hundred students eat there every day.

Lunch starts at half past eleven. We stand in a line and take a tray. Every day there is rice, soup and two kinds of meat or fish. There is also a vegetarian dish for students who do not eat meat. On Fridays, there is fruit or yoghurt for dessert.

Lunch is not expensive. It costs one dollar fifty. Some students bring food from home, and they can eat in the canteen too.

The canteen is clean, but it is very noisy. Everybody talks and laughs at the same time. My friends and I always sit at the table near the window, because it is a little quieter there.

After lunch, we put our trays on a table near the kitchen. Then we have thirty minutes to play outside before afternoon classes start.
? c | Where is the canteen? | *Next to the sports hall | Next to the library | On the top floor | On the second floor | The first paragraph says where. | It is on the ground floor, next to the sports hall.
? c | What time does lunch start? | *half past eleven | twelve o'clock | half past twelve | eleven o'clock | Lunch at the school canteen starts at half past eleven. | Lunch starts at half past eleven.
? c | When is there dessert in the canteen? | *On Fridays | Every day | On Mondays | On Wednesdays | The canteen only has fruit or yoghurt for dessert on Fridays. | On Fridays, there is fruit or yoghurt for dessert.
? c | What can students who bring food from home do? | *They can eat in the canteen. | They cannot eat in the canteen. | They must eat in the sports hall. | They must eat in the kitchen. | Students who bring their own food from home can eat in the canteen too. | they can eat in the canteen too.
? c | Why do the narrator and friends sit near the window? | *It is a little quieter | It is warmer | The food is better there | The teacher sits with them | The passage explains. | because it is a little quieter there.

## A letter from my pen friend | CO
Dear Linh,

Thank you for your letter and the photos of Ha Long Bay. It looks beautiful!

My name is Emma, and I live in a small town in the north of England. I am twelve years old. I have one brother. His name is Jack, and he is fifteen. We have a dog called Max.

My town is quiet. There is a river, a park and a small castle. Many tourists come to see the castle in the summer. In winter, it is very cold here, and sometimes it snows.

At school, my favourite subject is art. I love drawing animals. I do not like maths very much, because it is difficult for me. After school, I play the piano or go swimming with my friends.

What do you do at the weekend? What is the weather like in Viet Nam now? Please write soon and send more photos.

Your friend,
Emma
? c | Where does Emma live? | *In a small town in England | In a big city in England | In Ha Long Bay | In the south of England | Emma describes her home. | I live in a small town in the north of England.
? c | How old is Emma's brother? | *fifteen | twelve | sixteen | eighteen | Emma writes that her brother Jack is fifteen years old. | he is fifteen.
? c | When do many tourists come to see the castle? | *In the summer | In the winter | In the spring | In the autumn | Many tourists visit Emma's town to see the castle in the summer. | Many tourists come to see the castle in the summer.
? c | What is Emma's favourite subject? | *Art | Maths | Music | Science | Emma says so. | my favourite subject is art.
? c | What pet does Emma's family have? | *A dog called Max | A cat called Max | A rabbit called Max | A bird called Max | Emma writes in her letter that they have a dog called Max. | We have a dog called Max.

## The shop on our street | SH
There is a small shop at the end of our street. It belongs to Mr. and Mrs. Hoang. They opened it twenty years ago, and they still work there every day.

The shop sells many things. You can buy bread, milk, eggs, rice and fruit. There are also pens, notebooks and small toys for children. In the summer, they sell ice cream, and it is very popular.

The shop opens at six o'clock in the morning and closes at ten o'clock at night. Mr. Hoang works in the morning, and Mrs. Hoang works in the afternoon and evening. On Sundays, their son helps them.

I go to the shop almost every day. Sometimes my mother sends me to buy bread for breakfast. Mrs. Hoang always smiles and asks about my school.

There is a big supermarket in the town centre now, but many people on our street still like the small shop. It is near, it is friendly, and you never wait long.
? c | How many years ago did the Hoangs open the shop? | *twenty years | ten years | six years | thirty years | Mr. and Mrs. Hoang opened their small shop twenty years ago. | They opened it twenty years ago
? c | What is very popular in the summer? | *Ice cream | Bread | Toys | Milk | The second paragraph says so. | they sell ice cream, and it is very popular.
? c | Who helps on Sundays? | *Their son | Their daughter | The narrator | A friend | The third paragraph explains. | On Sundays, their son helps them.
? c | What time does the shop close at night? | *Ten o'clock | Nine o'clock | Six o'clock | Eight o'clock | The shop opens at six in the morning and closes at ten at night. | closes at ten o'clock at night.
? c | What does the narrator's mother sometimes send the narrator to do? | *Buy bread for breakfast | Work in the small shop | Play with small toys | Clean the supermarket | Sometimes the narrator's mother sends the narrator to buy bread for breakfast. | Sometimes my mother sends me to buy bread for breakfast.

## Sunday at the beach | TR
Every summer, my family goes to the beach on the first Sunday of July. The beach is one hour from our house by car.

This year, we left home at seven o'clock in the morning. My father drove, and my mother sat next to him. My sister and I sat in the back and sang songs.

The weather was sunny and hot. The sea was blue and warm. My sister and I swam for a long time, and my father built a big sandcastle with us. My mother read a book under a big umbrella.

For lunch, we ate at a small restaurant near the beach. We had fresh fish, rice and a salad. The fish was delicious. After lunch, we were tired, so we slept under the umbrella for an hour.

In the late afternoon, we walked along the beach and looked for shells. I found a big white shell, and now it is on my desk at home.

We drove home at six o'clock. It was a perfect day.
? c | When does the family go to the beach? | *On the first Sunday of July | Every weekend | In August | In June | The first paragraph says so. | on the first Sunday of July.
? c | How long does it take to drive to the beach? | *one hour | two hours | three hours | thirty minutes | The beach is one hour away from their house by car. | The beach is one hour from our house by car.
? c | What did the narrator's mother do at the beach? | *She read a book under a big umbrella. | She swam in the sea all morning. | She built a big sandcastle alone. | She sang songs in the back seat. | The narrator's mother sat under a big umbrella and read a book. | My mother read a book under a big umbrella.
? c | What did they eat for lunch? | *Fresh fish, rice and a salad | Chicken and noodles | Sandwiches | Bread and eggs | The fourth paragraph describes lunch. | We had fresh fish, rice and a salad.
? c | Where does the narrator keep the white shell? | *On a desk at home | Under an umbrella | Inside the family car | At a small restaurant | The narrator found a big white shell and keeps it on a desk at home. | now it is on my desk at home.

## The town library | PT
Our town library is in an old building in the centre of town. It is open from Tuesday to Saturday, from nine in the morning to six in the evening. It is closed on Sundays and Mondays.

The library is free for everyone. To borrow books, you need a library card. The card is free too. You can borrow six books for three weeks.

On the ground floor, there are books for adults, newspapers and computers. On the first floor, there is a big room for children. It has colourful chairs, picture books and games. Every Saturday at ten o'clock, a librarian reads stories to young children.

There is also a quiet room for students. Many students study there after school, because it is calm and there is free internet.

I go to the library every Saturday with my little brother. He listens to the stories, and I choose new books. My favourite books are adventure stories.
? c | When is the library closed? | *On Sundays and Mondays | On Saturdays | Every afternoon | On Tuesdays | The first paragraph says so. | It is closed on Sundays and Mondays.
? c | How many books can you borrow? | *six books | three books | ten books | two books | With a library card, you can borrow six books for three weeks. | You can borrow six books for three weeks.
? c | How much does a library card cost? | *It is free. | It costs one dollar. | It costs three dollars. | It costs six dollars. | The library and the library card are both free for everyone. | The card is free too.
? c | What happens every Saturday at ten o'clock? | *A librarian reads stories to children | The library closes | Students take tests | The library opens | The third paragraph says so. | Every Saturday at ten o'clock, a librarian reads stories to young children.
? c | What kind of books does the narrator like best? | *Adventure stories | Picture books | Old newspapers | History books | The narrator goes to the library to choose adventure stories, which are their favourite. | My favourite books are adventure stories.

## A rainy day at home | NW
It rained all day on Saturday, so my family stayed at home. In the morning, it was dark and cold, and we could not go to the park.

My mother said, "Let's cook something together." We made pancakes for breakfast. My little sister put too much sugar on hers, and we all laughed.

After breakfast, my father found an old box of photos. We sat on the floor and looked at them. There were photos of my parents when they were young. My father had long hair, and my mother wore big glasses. They looked very different!

In the afternoon, my sister and I played a board game. I won the first game, and she won the second. Then we watched a film about a family of bears.

In the evening, the rain stopped. We opened the window, and the air smelled fresh and clean. I was surprised, because it was a very nice day, even with the rain.
? c | Why did the family stay at home? | *It rained all day | They were ill | The park was closed | It was too hot | The first paragraph explains. | It rained all day on Saturday, so my family stayed at home.
? c | What did they make for breakfast? | *pancakes | sandwiches | fried rice | noodle soup | The narrator and their family cooked pancakes together for breakfast. | We made pancakes for breakfast.
? c | What kind of hair did the narrator's father have in the old photos? | *Long hair | Short hair | White hair | No hair | In the old photos from when he was young, the father had long hair. | My father had long hair
? c | Who won the second board game? | *The narrator's sister | The narrator | The father | The mother | The fourth paragraph says so. | she won the second.
? c | When did the rain stop? | *In the evening | In the morning | At breakfast | In the afternoon | It rained all day, and the rain finally stopped in the evening. | In the evening, the rain stopped.

## My cat Mimi | AN
I have a cat. Her name is Mimi, and she is four years old. She is grey and white, and she has big green eyes.

Mimi sleeps a lot. She sleeps on my bed at night, and in the day she sleeps on the sofa or near the window, in the sun. My mother says Mimi sleeps sixteen hours a day!

Every morning, I give Mimi her breakfast before I go to school. She eats cat food and drinks water. She does not like milk. In the evening, she eats again at six o'clock.

Mimi likes playing with a small ball and a piece of string. She runs after the ball and jumps very high. She does not like dogs, and she hides under the bed when our neighbour's dog barks.

When I come home from school, Mimi always waits for me at the door. I think she is happy to see me. She is my best friend at home.
? c | How old is Mimi? | *four years old | six years old | two years old | ten years old | The narrator says their cat Mimi is four years old. | she is four years old.
? c | What colour are Mimi's eyes? | *Green | Blue | Brown | Yellow | The first paragraph describes her. | she has big green eyes.
? c | How does Mimi feel about milk? | *She does not like it. | She likes it very much. | She drinks it every morning. | She loves it at six o'clock. | Mimi eats cat food and drinks water, and she does not like milk. | She does not like milk.
? c | What does Mimi do when the neighbour's dog barks? | *Hides under the bed | Runs outside | Barks back | Plays with the dog | The fourth paragraph explains. | she hides under the bed when our neighbour's dog barks.
? c | Where does Mimi wait when the narrator comes home? | *At the door | Under the bed | On the sofa | Near the window | When the narrator comes home from school, Mimi always waits at the door. | Mimi always waits for me at the door.

## A visit to the doctor | HE
Last Tuesday, I did not feel well. I had a sore throat and a headache, and I was very hot. My mother took me to the doctor in the afternoon.

The doctor's office is near the market. We waited for twenty minutes, and then a nurse called my name. The doctor was a kind woman with grey hair. She looked at my throat and listened to my chest.

"You have a cold and a small fever," she said. "You need to rest at home for three days. Drink a lot of water and warm tea with honey."

She gave my mother some medicine for me. I took it three times a day, after meals. I did not go to school on Wednesday, Thursday or Friday. I stayed in bed and read books.

On Saturday, I felt much better. My throat did not hurt, and I was not hot. On Monday, I went back to school and saw my friends again.
? c | What was wrong with the narrator? | *A sore throat, a headache and a fever | A broken arm | A stomach ache | A toothache | The first paragraph describes it. | I had a sore throat and a headache, and I was very hot.
? c | How long did they wait at the doctor's office? | *twenty minutes | ten minutes | thirty minutes | forty minutes | They waited for twenty minutes before a nurse called the narrator's name. | We waited for twenty minutes
? c | Who was the doctor? | *A kind woman with grey hair | A young man with black hair | A tall man with glasses | A young woman with a cold | The doctor at the office was a kind woman with grey hair. | The doctor was a kind woman with grey hair.
? c | How many days did the narrator rest at home? | *Three | Two | Five | Four | The doctor says so. | You need to rest at home for three days.
? c | When did the narrator feel much better? | *On Saturday | On Tuesday | On Wednesday | On Thursday | The narrator rested for three days and felt much better on Saturday. | On Saturday, I felt much better.

## Minh's birthday party | PF
Yesterday was my friend Minh's birthday. He is now eleven years old. His parents had a party for him at their house.

Ten children came to the party. We played games in the garden. My favourite game was a race with eggs on spoons. I dropped my egg, but it was fun!

At four o'clock, Minh's mother brought a big chocolate cake with eleven candles. We sang "Happy Birthday", and Minh blew out the candles. Then we ate the cake. It was delicious.

Minh got many presents. His parents gave him a new bike. His grandmother gave him a book about dinosaurs. I gave him a football, because he loves football. He said it was his favourite present, and he wanted to play with it right away.

At the end of the party, Minh's father took photos of all the children. Then our parents came to take us home. It was a great party, and I want a party like that for my birthday too.
? c | How old is Minh now? | *eleven | ten | twelve | nine | Yesterday was Minh's birthday, and he is now eleven years old. | He is now eleven years old.
? c | How many children came to the party? | *Ten | Eleven | Twenty | Twelve | The second paragraph says so. | Ten children came to the party.
? c | What happened to the narrator during the egg race? | *The narrator dropped the egg. | The narrator stayed inside the house. | The narrator did not play the game. | The narrator cried and went home. | In the egg race on spoons, the narrator dropped their egg, but had fun. | I dropped my egg, but it was fun!
? c | What did the narrator give Minh? | *A football | A book about dinosaurs | A new bike | A new shirt | The fourth paragraph says so. | I gave him a football, because he loves football.
? c | Who took photos of all the children? | *Minh's father | Minh's mother | Minh's grandmother | The narrator | At the end of the birthday party, Minh's father took photos of all the children. | Minh's father took photos of all the children.

## Our football team | HS
I play in a football team at my school. There are fourteen players in the team, and we are all eleven or twelve years old. Our coach is Mr. Lam. He is a PE teacher.

We practise two times a week, on Tuesday and Thursday after school. Practice starts at half past four and finishes at six. First we run around the field, and then we practise passing and shooting. At the end, we play a short match.

On Saturdays, we sometimes play against other schools. Last Saturday, we played against Green Hill School. It was a difficult match, but we won two goals to one. I scored the first goal!

Mr. Lam says the most important thing is to work as a team. He says we must help each other and never get angry with a teammate.

After the match, our parents bought us ice cream. I was very tired, but very happy.
? c | How many players are in the team? | *fourteen | eleven | twelve | sixteen | There are fourteen players in the narrator's school football team. | There are fourteen players in the team
? c | When does the team practise? | *Tuesday and Thursday after school | Every day | Saturday morning | Sunday afternoon | The second paragraph says so. | on Tuesday and Thursday after school.
? c | What was the score against Green Hill School? | *Two goals to one | One goal to one | Three goals to two | One goal to zero | The third paragraph says so. | we won two goals to one.
? c | Which goal did the narrator score in the match? | *The first goal | The second goal | The third goal | The fourth goal | The team won two to one, and the narrator scored the first goal. | I scored the first goal!
? c | What is Mr. Lam's job? | *He is a PE teacher. | He is a bus driver. | He is a doctor. | He is a nurse. | The team's coach is Mr. Lam, and he is a PE teacher at school. | He is a PE teacher.

## A new bike | TP
For my twelfth birthday, my parents gave me a new bike. It is red and black, and it has a bell and a small basket at the front.

Before, I walked to school every day. It took twenty-five minutes. Now I ride my bike, and it only takes ten minutes. I leave home later and I can sleep a little longer in the morning!

My father taught me some rules. I must always wear a helmet. I must ride on the right side of the road, and I must stop at red lights. At night, I must turn on the lights on my bike.

On Sundays, I ride with my father to the lake. It is about five kilometres from our house. We ride around the lake, and then we have a drink at a small café.

I take care of my bike. Every week, I clean it, and I check the tyres. I want to keep it for a long time.
? c | What is at the front of the bike? | *A small basket | A big box | A light only | A blue bag | The first paragraph describes the bike. | it has a bell and a small basket at the front.
? c | How long does the ride to school take? | *ten minutes | twenty-five minutes | five minutes | fifteen minutes | Now that the narrator rides a bike, the trip to school only takes ten minutes. | it only takes ten minutes.
? c | What is the rule about wearing a helmet? | *The narrator must always wear one. | The narrator must never wear one. | The narrator wears one only at night. | The narrator wears one only on Sundays. | One of the father's rules is that the narrator must always wear a helmet. | I must always wear a helmet.
? c | How far is the lake from the house? | *About five kilometres | About ten kilometres | One kilometre | About twenty kilometres | The fourth paragraph says so. | It is about five kilometres from our house.
? c | How often does the narrator clean the bike? | *Every week | Every day | Every month | Every year | The narrator cleans the new bike and checks the tyres every week. | Every week, I clean it

## The night market | SH
Every Friday and Saturday evening, there is a night market in the centre of our town. It opens at six o'clock and closes at eleven.

The market is in a long street. There are more than one hundred stalls. Some stalls sell clothes, bags and shoes. Other stalls sell toys, phone cases and souvenirs for tourists. The prices are cheap, and you can ask for a lower price.

The best part of the market is the food. There are stalls with grilled meat, noodle soup, spring rolls and sweet cakes. There are also fruit drinks in many colours. My favourite is mango juice.

The market is always busy, and there is music in the street. Many tourists visit it, and many local families come too. Children love the small games, where you can win a toy.

Last Friday, I went to the market with my cousin. We ate spring rolls and drank mango juice. I bought a blue phone case. It was a great evening.
? c | When is the night market open? | *Every Friday and Saturday evening | Every evening | Only on Sundays | Every Saturday morning | The first paragraph says so. | Every Friday and Saturday evening
? c | What time does the market close? | *eleven o'clock | six o'clock | nine o'clock | ten o'clock | The night market opens at six o'clock and closes at eleven. | It opens at six o'clock and closes at eleven.
? c | What can you do about the prices at the market? | *You can ask for a lower price. | You cannot ask for a lower price. | You must pay very high prices. | You can get everything for free. | The prices at the night market are cheap, and you can ask for a lower price. | you can ask for a lower price.
? c | What is the narrator's favourite drink? | *Mango juice | Orange juice | Coconut water | Apple juice | The third paragraph says so. | My favourite is mango juice.
? c | What did the narrator buy at the night market? | *A blue phone case | A new bag | A small toy | A pair of shoes | Last Friday, the narrator went to the night market and bought a blue phone case. | I bought a blue phone case.

## Visiting the city | TR
Last month, I visited Ha Noi with my parents for three days. It was my first time in a big city.

On the first day, we walked around Hoan Kiem Lake. There were many people walking and doing exercise. We saw a small red bridge and an old temple on the lake.

On the second day, we visited a museum. It had old clothes, tools and photos. I learned a lot about the history of the city. In the afternoon, we drank egg coffee in a small café. It was sweet and creamy, and I loved it.

On the third day, we went shopping in the Old Quarter. The streets were narrow and very busy, with a lot of motorbikes. Each street sold different things, like shoes, silk or paper.

The city was noisy, but it was very interesting. I want to go back one day and see more places.
? c | How many days was the visit? | *three days | two days | four days | five days | The narrator and their parents visited Ha Noi for three days. | for three days.
? c | What did they see on the lake? | *A small red bridge and an old temple | A big ship | A swimming pool | A tall hotel | The second paragraph describes it. | We saw a small red bridge and an old temple on the lake.
? c | What did the narrator drink in the café? | *Egg coffee | Green tea | Orange juice | Hot chocolate | The third paragraph says so. | we drank egg coffee in a small café.
? c | What were the streets in the Old Quarter like? | *Narrow and very busy | Wide and very quiet | Wide and very empty | Quiet with few people | In the Old Quarter, the streets were narrow and very busy with motorbikes. | The streets were narrow and very busy
? c | What does the narrator say about visiting the city again? | *The narrator wants to go back one day. | The narrator never wants to go back. | The narrator went back yesterday. | The narrator thinks it was boring. | The narrator found the city very interesting and wants to go back one day. | I want to go back one day

## Learning to swim | HS
When I was eight, I could not swim. I was afraid of the water. My mother said, "Everybody needs to learn to swim. It is important." So she took me to swimming lessons at the sports centre.

The lessons were on Saturday mornings at nine o'clock. My teacher was a young man called Huy. He was very patient. In the first lesson, we only played in the small pool. The water was not deep, and I could stand up.

Every week, I learned something new. First, I learned to put my face in the water. Then I learned to kick my legs. After two months, I could swim across the small pool.

After six months, I could swim in the big pool. I was so happy! Now I am eleven, and I love swimming. I go to the pool every week with my friends.

I am not afraid of water now. I want to learn to swim in the sea next summer.
? c | How old was the narrator then? | *eight | eleven | six | two | When the narrator was eight years old, they could not swim. | When I was eight, I could not swim.
? c | When were the lessons? | *Saturday mornings at nine o'clock | Sunday afternoons | Every evening | Friday afternoons | The second paragraph says so. | The lessons were on Saturday mornings at nine o'clock.
? c | What did the narrator do in the first swimming lesson? | *Only played in the small pool | Swam across the big pool | Swam in the sea with Huy | Put their face in the deep pool | In the first lesson, the narrator only played in the small pool. | In the first lesson, we only played in the small pool.
? c | After how long could the narrator swim in the big pool? | *Six months | Two months | One year | Two years | The fourth paragraph says so. | After six months, I could swim in the big pool.
? c | Where does the narrator want to learn to swim next summer? | *In the sea | In a river | In a lake | In the small pool | Now the narrator loves swimming and wants to learn to swim in the sea next summer. | I want to learn to swim in the sea next summer.

## The school bus | TP
I go to school by school bus every day. The bus stops at the corner of my street at a quarter past seven. If I am late, I must walk, and it takes forty minutes!

The bus is yellow and big. It has forty seats. The driver is Mr. Phong. He is friendly, and he always says good morning to the children. He drives slowly and carefully.

There are many rules on the bus. We must sit down and wear a seat belt. We must not eat or drink. We must not shout. A teacher sits at the front and helps the younger children.

The trip takes twenty minutes. I always sit with my friend Lan. We talk about our homework or our favourite songs. Sometimes we read together.

In the afternoon, the bus takes us home at half past four. I like the school bus, because it is safe and I can see my friends.
? c | What time does the bus stop at the corner? | *a quarter past seven | half past four | seven o'clock | a quarter to eight | The school bus stops at the corner of the street at a quarter past seven. | at a quarter past seven.
? c | How many seats does the bus have? | *Forty | Twenty | Fifty | Thirty | The second paragraph says so. | It has forty seats.
? c | Which rule must students follow on the school bus? | *They must not eat or drink. | They can eat lunch together. | They must stand near the door. | They can shout with their friends. | One of the rules on the bus is that students must not eat or drink. | We must not eat or drink.
? c | Who sits at the front to help? | *A teacher | The narrator | A parent | An older student | The third paragraph says so. | A teacher sits at the front and helps the younger children.
? c | Who does the narrator always sit with on the bus? | *A friend called Lan | The driver Mr. Phong | The school teacher | A younger student | The narrator always sits with their friend Lan and talks or reads together. | I always sit with my friend Lan.

## Our English teacher | ED
Our English teacher is Ms. Hoa. She is about thirty years old, and she has short black hair and glasses. She is from Hue, but she studied in Australia for two years.

Ms. Hoa's lessons are never boring. She uses songs, games and videos. Every Monday, we learn a new English song. My favourite song is about the weather.

She always speaks English in class, but she speaks slowly and uses her hands to help us understand. When we make a mistake, she smiles and helps us. She says mistakes are a normal part of learning.

Every Friday, we have a short test with ten words. If we get all ten words right, we get a star. When we have five stars, we can choose a book from the class library.

I like Ms. Hoa very much. Before, English was difficult for me. Now it is my favourite subject, and I want to visit an English-speaking country one day.
? c | Where did Ms. Hoa study for two years? | *In Australia | In England | In Hue | In America | The first paragraph says so. | she studied in Australia for two years.
? c | What do students learn every Monday? | *A new English song | Ten new words | A poem | A short story | The second paragraph says so. | Every Monday, we learn a new English song.
? c | What does Ms. Hoa do when students make a mistake? | *She smiles and helps them. | She gets angry and shouts. | She gives them a short test. | She takes away their stars. | When students make a mistake, Ms. Hoa smiles and helps them understand. | When we make a mistake, she smiles and helps us.
? c | How many stars do students need to choose a book? | *five stars | ten stars | two stars | three stars | Students can choose a book from the class library when they have five stars. | When we have five stars, we can choose a book
? c | What is the narrator's favourite subject now? | *English | Maths | Music | History | English used to be difficult, but now it is the narrator's favourite subject. | Now it is my favourite subject

## A family picnic | PF
On Sunday, my family had a picnic in the park near our house. The weather was warm and sunny, with a few small clouds.

We left home at ten o'clock. My father carried a big blanket, and my mother carried a basket with food. My brother and I carried a ball and some drinks.

We found a nice place under a big tree, near a small pond. We put the blanket on the grass. In the basket, there were sandwiches, boiled eggs, fruit and a cake. My grandmother made the cake. It was a banana cake, and it was very sweet.

After lunch, my brother and I played football. My parents sat on the blanket and talked. Later, we fed bread to the ducks in the pond. A man told us that bread is not good for ducks, so we stopped.

At three o'clock, it started to get cloudy, so we went home. It was a lovely day together.
? c | What time did they leave home? | *ten o'clock | three o'clock | twelve o'clock | nine o'clock | The family left home at ten o'clock on Sunday for their picnic. | We left home at ten o'clock.
? c | Where did they sit? | *Under a big tree near a pond | Next to the road | On a bench | At a wooden table | The third paragraph says so. | We found a nice place under a big tree, near a small pond.
? c | Who made the cake? | *The grandmother | The mother | The father | The narrator | The third paragraph says so. | My grandmother made the cake.
? c | What did they do after a man said bread is bad for ducks? | *They stopped feeding the ducks. | They gave them banana cake. | They fed them all afternoon. | They gave them boiled eggs. | After a man told them bread is not good for ducks, they stopped. | so we stopped.
? c | What happened to the weather at three o'clock? | *It started to get cloudy. | It started to rain hard. | It became very hot and dry. | The sun came out again. | At three o'clock, the sky started to get cloudy, so they went home. | At three o'clock, it started to get cloudy

## At the hotel | TR
Welcome to the Sea View Hotel! We hope you enjoy your stay. Here is some information for our guests.

Breakfast is in the restaurant on the ground floor. It is from half past six to ten o'clock every morning. There is bread, eggs, noodles, fruit, coffee and tea.

The swimming pool is on the roof. It is open from seven in the morning to eight in the evening. Please wear a swimming cap in the pool. Children under ten must be with an adult.

There is free Wi-Fi in all rooms. The password is on the card in your room. If you need help, call reception by pressing nine on your room phone. Reception is open twenty-four hours a day.

Check-out time is twelve o'clock. If you want to leave your bags after check-out, you can leave them at reception for free.

We have bicycles for guests. You can borrow one for free for three hours. Please ask at reception.
? c | Where is the swimming pool? | *On the roof | On the ground floor | Next to the restaurant | Behind the hotel | The third paragraph says so. | The swimming pool is on the roof.
? c | What number do you press to call reception? | *nine | six | seven | three | Guests who need help can call reception by pressing nine on their room phone. | call reception by pressing nine on your room phone.
? c | What is the pool rule for children under ten? | *They must be with an adult. | They can swim alone anytime. | They cannot go in the pool. | They can only swim after eight. | Children under ten cannot use the pool alone and must be with an adult. | Children under ten must be with an adult.
? c | What time is check-out? | *Twelve o'clock | Ten o'clock | Two o'clock | Eleven o'clock | The fifth paragraph says so. | Check-out time is twelve o'clock.
? c | How much does it cost for guests to borrow a bicycle for three hours? | *It is free. | It costs nine dollars. | It costs three dollars. | It costs ten dollars. | Hotel guests can ask at reception to borrow a bicycle for free for three hours. | You can borrow one for free for three hours.

## My bedroom | HF
My bedroom is small, but I love it. It is on the second floor of our house, and it has one big window. From the window, I can see the street and a tall tree.

The walls are light blue, and the floor is wooden. My bed is next to the window. On the bed, there is a blue blanket and two pillows. Under the bed, I keep my shoes and a box of old toys.

Next to the bed, there is a small table with a lamp and a clock. My desk is on the other side of the room. I do my homework there every evening. On the desk, there is a computer and a cup with many pens.

On the wall, there are some posters of my favourite football players. There is also a calendar with photos of animals.

I clean my room every Saturday morning. My mother says it is the tidiest room in the house! I am not sure that is true, but I try.
? c | What can the narrator see from the window? | *The street and a tall tree | The sea | A park | A river | The first paragraph says so. | I can see the street and a tall tree.
? c | What colour are the walls? | *Light blue | White | Green | Yellow | The second paragraph says so. | The walls are light blue
? c | What does the narrator keep under the bed? | *shoes and a box of old toys | a computer and many pens | a blue blanket and two pillows | posters and an animal calendar | The narrator keeps their shoes and a box of old toys under the bed. | I keep my shoes and a box of old toys.
? c | What is on the posters on the narrator's wall? | *Football players | Famous singers | Wild animals | Tall trees | On the bedroom wall, there are posters of the narrator's favourite football players. | there are some posters of my favourite football players.
? c | When does the narrator clean the bedroom? | *Every Saturday morning | Every Sunday morning | Every Friday evening | Every Monday afternoon | The narrator cleans their bedroom every Saturday morning. | I clean my room every Saturday morning.

## The weather in my town | NW
My town is in the south of Viet Nam, so it is warm all year. We do not have four seasons like some countries. We have only two seasons: the dry season and the rainy season.

The dry season is from December to April. It is sunny almost every day, and it does not rain much. In March and April, it is very hot, sometimes thirty-five degrees. People drink a lot of cold drinks and stay inside in the middle of the day.

The rainy season is from May to November. It rains almost every afternoon, but usually not for a long time. The rain is very heavy, and sometimes the streets are full of water. After the rain, the air is cooler and fresh.

I like the dry season, because I can play outside after school. My sister likes the rainy season, because she loves the sound of the rain on the roof.

Tourists usually visit my town in the dry season.
? c | How many seasons does the town have? | *two seasons | four seasons | three seasons | five seasons | The town is in the south of Viet Nam and has only two seasons. | We have only two seasons
? c | When is the dry season? | *From December to April | From May to November | All year | From June to August | The second paragraph says so. | The dry season is from December to April.
? c | How long does it usually rain in the rainy season? | *Not for a long time | All day long | From morning to night | Every hour of the day | In the rainy season, it rains almost every afternoon, but usually not for a long time. | but usually not for a long time.
? c | Why does the narrator's sister like the rainy season? | *She loves the sound of the rain on the roof | She can play outside | It is very hot | She likes seeing many tourists | The fourth paragraph says so. | she loves the sound of the rain on the roof.
? c | When do tourists usually visit the town? | *In the dry season | In the rainy season | Only in November | Only in May and June | Tourists usually visit the narrator's town during the sunny dry season. | Tourists usually visit my town in the dry season.

## A day on the farm | NW
My uncle has a farm in the countryside. Last summer, I stayed with him for one week.

Every day on the farm starts very early. My uncle gets up at five o'clock. First, he feeds the chickens and the pigs. Then he works in the rice field. I helped him with the chickens. I gave them food and found eggs. One morning, I found twelve eggs!

My aunt grows vegetables in a big garden next to the house. There are tomatoes, beans, cabbages and chillies. I helped her water the plants in the evening, when it was not too hot.

The farm also has two cows and a big dog called Den. Den is black, and he follows my uncle everywhere.

Life on the farm is quiet. There are no cars and no shops near the house. At night, the sky is very dark, and you can see many stars. I want to go back next summer.
? c | How long did the narrator stay on the farm? | *one week | two weeks | one month | three days | Last summer, the narrator stayed on their uncle's farm for one week. | I stayed with him for one week.
? c | What time does the uncle get up? | *Five o'clock | Six o'clock | Seven o'clock | Eight o'clock | The second paragraph says so. | My uncle gets up at five o'clock.
? c | How many eggs did the narrator find one morning? | *Twelve | Ten | Twenty | Eight | The second paragraph says so. | One morning, I found twelve eggs!
? c | When did the narrator help the aunt water the plants? | *In the evening | In the morning | At twelve noon | In the afternoon | They watered the vegetables in the evening when it was not too hot. | I helped her water the plants in the evening
? c | How many shops are near the uncle's house? | *No shops | Many shops | Two shops | Twelve shops | Life on the farm is quiet because there are no cars and no shops near the house. | There are no cars and no shops near the house.

## Buying new clothes | SH
Next week, I am going to my cousin's wedding, so I need some new clothes. On Saturday, my mother and I went shopping at the shopping centre.

First, we went to a big clothes shop. There were many beautiful dresses, but they were too expensive. One dress cost one hundred dollars! My mother said, "That is too much."

Then we went to a smaller shop on the second floor. The clothes were cheaper there. I tried on a yellow dress and a green dress. The yellow dress was too big, but the green dress was perfect. It cost thirty-five dollars.

I also needed new shoes. We found white shoes in a shoe shop next to the café. They were comfortable and cost twenty dollars.

After shopping, we had ice cream in the café. My mother had chocolate, and I had strawberry. I was very happy with my new clothes. Now I am ready for the wedding!
? c | Why does the narrator need new clothes? | *To go to a cousin's wedding | To start a new school | For a holiday | For a birthday party | The first paragraph explains. | I am going to my cousin's wedding
? c | Why did they not buy a dress in the first shop? | *The dresses were too expensive. | The dresses were all very cheap. | There were no dresses in the shop. | The shop was closed on Saturday. | They did not buy a dress in the first shop because the dresses were too expensive. | they were too expensive.
? c | Why didn't the narrator buy the yellow dress? | *It was too big | It was too expensive | It was the wrong colour | It was too small | The third paragraph explains. | The yellow dress was too big
? c | How much did the green dress cost? | *thirty-five dollars | twenty dollars | one hundred dollars | fifteen dollars | The green dress in the smaller shop fit well and cost thirty-five dollars. | It cost thirty-five dollars.
? c | Where was the shoe shop? | *Next to the café | Far from the café | Inside the café | In the big clothes shop | They found white shoes in a shoe shop next to the café. | in a shoe shop next to the café.

## My father's job | WK
My father is a nurse. He works at the big hospital in our city. Many people think that nurses are always women, but my father says that is not true. In his team, there are six men and twenty women.

My father works in the children's part of the hospital. He looks after sick children and helps the doctors. He gives medicine, checks temperatures and talks to parents. He says talking to parents is a very important part of his job.

His job is not easy. Sometimes he works at night, from eight in the evening to eight in the morning. Then he sleeps in the day, and we must be quiet at home.

My father loves his job. He says the best moment is when a sick child gets better and goes home with a big smile.

When I grow up, I want to help people too. Maybe I will be a doctor.
? c | Where does the father work? | *At the big hospital in the city | At a school | At a small clinic | At a bank | The first paragraph says so. | He works at the big hospital in our city.
? c | How many men are in his team? | *six | twenty | eight | twelve | In the father's hospital team, there are six men and twenty women. | there are six men and twenty women.
? c | What does he say is very important? | *Talking to parents | Working at night | Wearing a uniform | Working alone | The second paragraph says so. | He says talking to parents is a very important part of his job.
? c | What does the text say about the father working at night? | *He sometimes works at night. | He never works at night. | He works every single night. | He only works in the morning. | The father's job is hard because he sometimes works at night from eight to eight. | Sometimes he works at night
? c | What does the narrator say about helping people in the future? | *The narrator wants to help people. | The narrator does not want to help. | The narrator never wants to work. | The narrator only wants to play. | When the narrator grows up, they want to help people too. | When I grow up, I want to help people too.
"""

PASSAGES["A1"] += """
## A trip by train | TP
Last summer, my grandmother and I took the train from Ho Chi Minh City to Nha Trang. It was my first train trip, and I was very excited.

The train left the station at nine o'clock at night. We had a small room with four beds. Two other people slept in our room, a young woman and her son. The boy was six, and he was very friendly.

I slept in the top bed. It was a little small, but it was fun. I looked out of the window and saw lights from small towns. The train made a soft sound all night, and I slept very well.

In the morning, a man came with a trolley. He sold coffee, tea, bread and noodles. My grandmother had coffee, and I had noodles.

We arrived in Nha Trang at seven o'clock in the morning. From the window, I could see the blue sea. Now I always want to travel by train.
? c | Where did they travel to? | *Nha Trang | Ha Noi | Da Lat | Hue | The first paragraph says so. | from Ho Chi Minh City to Nha Trang.
? c | What time did the train leave? | *nine o'clock at night | seven o'clock in the morning | six o'clock in the evening | ten o'clock at night | The train from Ho Chi Minh City to Nha Trang left at nine o'clock at night. | The train left the station at nine o'clock at night.
? c | Which bed did the narrator sleep in on the train? | *The top bed | The bottom bed | A seat on the train | A bed in a hotel | In their small room with four beds, the narrator slept in the top bed. | I slept in the top bed.
? c | What did the narrator have for breakfast? | *Noodles | Bread | Coffee | Tea | The fourth paragraph says so. | My grandmother had coffee, and I had noodles.
? c | How did the narrator sleep on the train? | *Very well | Very badly | Not at all | Only for ten minutes | The train made a soft sound all night, and the narrator slept very well. | I slept very well.

## The new park | PT
There is a new park in our town. It opened in March, and now it is very popular with families.

The park is big. In the middle, there is a lake with ducks and fish. Around the lake, there is a path for walking and running. Many old people walk there early in the morning, and young people run there in the evening.

There is a playground for children with swings, slides and a sandpit. Next to the playground, there are tables and chairs where parents can sit. There is also a small café that sells drinks and ice cream.

On the north side of the park, there is a big field. On weekends, children play football there, and families have picnics. There are many trees, so it is cool even in the summer.

The park is clean, because there are many bins. Dogs are welcome, but they must be on a lead. The park opens at five in the morning and closes at ten at night.
? c | When did the park open? | *in March | in April | in January | in December | The new park in the town opened in March and is popular with families. | It opened in March
? c | What is in the middle of the park? | *A lake | A playground | A café | A big field | The second paragraph says so. | In the middle, there is a lake with ducks and fish.
? c | Who runs around the lake in the evening? | *Young people | Old people | Children | Parents | The second paragraph says so. | young people run there in the evening.
? c | What is the rule for dogs in the park? | *They must be on a lead. | They can run freely. | They cannot go into the park. | They must stay at home. | Dogs are welcome in the new park, but they must be on a lead. | they must be on a lead.
? c | What time does the park close at night? | *At ten o'clock | At five o'clock | At eight o'clock | At nine o'clock | The park opens at five in the morning and closes at ten at night. | closes at ten at night.

## Cooking with my mum | FD
Every Sunday, I cook lunch with my mum. It is my favourite part of the week.

Last Sunday, we made fried rice with chicken and vegetables. First, we washed the vegetables: carrots, peas and green onions. My mum cut the chicken, because the knife is very sharp. I cut the carrots into small pieces. It was slow, but my mum said I did a good job.

Then my mum cooked the chicken in a big pan with a little oil. After five minutes, we added the vegetables and the rice. I mixed everything with a big spoon. Finally, we added two eggs and some fish sauce.

The kitchen smelled wonderful. My dad and my sister came into the kitchen and asked, "Is it ready?"

We ate lunch together at one o'clock. Everybody said the fried rice was delicious. I was very proud. Next Sunday, I want to make a vegetable soup, and my mum says I can try to cook it alone.
? c | When does the narrator cook with Mum? | *Every Sunday | Every day | Every Saturday | Every Friday | The first paragraph says so. | Every Sunday, I cook lunch with my mum.
? c | Who cut the chicken? | *The mum | The narrator | The dad | The sister | The second paragraph explains. | My mum cut the chicken, because the knife is very sharp.
? c | How many eggs did they add? | *two | five | one | four | At the end of cooking the fried rice, they added two eggs and fish sauce. | we added two eggs and some fish sauce.
? c | What time did the family eat lunch? | *At one o'clock | At twelve o'clock | At eleven o'clock | At two o'clock | The whole family ate the fried rice together for lunch at one o'clock. | We ate lunch together at one o'clock.
? c | What does the narrator want to cook next Sunday? | *A vegetable soup | Fried rice with chicken | A sweet banana cake | Pancakes with eggs | Next Sunday, the narrator wants to try cooking a vegetable soup alone. | Next Sunday, I want to make a vegetable soup

## An email from Tom | CO
Hi Nam,

How are you? I'm sorry I didn't write last week. I was very busy with exams at school. They finished on Friday, and now I'm on holiday for two weeks!

Next week, my family is going to the mountains. We are going to stay in a small wooden house near a lake. My dad wants to go fishing every morning. My mum wants to walk in the forest. I want to ride my bike and swim in the lake, but my mum says the water is very cold!

I have some news. We have a new dog! Her name is Bella, and she is three months old. She is very small and white, and she loves playing with my shoes. My mum is not happy about that!

When is your summer holiday? Are you going anywhere? Please write and tell me. And please send a photo of your new house.

Bye for now,
Tom
? c | Why didn't Tom write last week? | *He was busy with exams | He was ill | He was on holiday | He was in the mountains | Tom explains. | I was very busy with exams at school.
? c | How long is Tom's holiday? | *two weeks | one week | three months | one month | Tom's exams finished on Friday, and now he is on holiday for two weeks. | now I'm on holiday for two weeks!
? c | What does Tom's dad want to do? | *Go fishing | Walk in the forest | Swim in the lake | Ride a bike | Tom explains. | My dad wants to go fishing every morning.
? c | What does Tom's new dog Bella look like? | *She is very small and white. | She is very big and black. | She is grey and green. | She is big and brown. | Tom writes that his new three-month-old dog Bella is very small and white. | She is very small and white
? c | What does Tom ask Nam to send him? | *A photo of his new house | A photo of his new dog | A photo of the mountains | A photo of his old school | At the end of the email, Tom asks Nam to send a photo of his new house. | please send a photo of your new house.

## The school concert | ED
Every year in December, our school has a concert for parents. This year, it was on Friday evening in the school hall.

Students from every class took part. The youngest children sang a song about animals. They wore funny animal hats, and everybody laughed and clapped. Then some older students played the guitar and the piano.

My class danced a traditional dance. We practised for three weeks after school. I was very nervous before we started, but when the music began, I felt better. I did not make any mistakes!

The best part of the evening was a song by our teachers. They sang in English, and they were not very good, but it was very funny. All the students sang with them.

After the concert, there were cakes and drinks for everyone. The headteacher said thank you to the students and the parents. My parents said they were proud of me. I can't wait for next year's concert.
? c | When is the concert every year? | *In December | In June | In September | In March | The first paragraph says so. | Every year in December
? c | What did the youngest children wear? | *Funny animal hats | Traditional clothes | Football shirts | School uniforms | The second paragraph says so. | They wore funny animal hats
? c | How long did the narrator's class practise? | *three weeks | two weeks | one month | five days | The narrator's class practised their traditional dance for three weeks after school. | We practised for three weeks after school.
? c | How did the narrator do in the traditional dance? | *The narrator made no mistakes. | The narrator made some mistakes. | The narrator forgot the dance. | The narrator did not dance at all. | When the music started, the narrator felt better and did not make any mistakes. | I did not make any mistakes!
? c | What language did the teachers sing in? | *English | Vietnamese | Japanese | French | The teachers sang a funny song in English, and the students sang with them. | They sang in English

## A lost dog | AN
On Tuesday afternoon, I was walking home from school when I saw a small dog in the street. It was brown, with one white ear, and it looked scared. It did not have a collar.

I stopped and spoke to it softly. After a few minutes, the dog came to me. I gave it some water from my bottle. Then I carried it home.

My mother said, "This dog has a family. Somebody is looking for it." We took a photo of the dog and put it on the neighbourhood group on her phone. We wrote, "Did you lose this dog? Please call us."

That evening, a woman called. She lived two streets away, and the dog's name was Peanut. Peanut ran out of her garden in the morning, and her children were very sad.

Thirty minutes later, the woman and her two children came to our house. When Peanut saw the children, it jumped and barked happily. The children thanked me many times and gave me a box of chocolates.
? c | What did the dog look like? | *Brown with one white ear | Black and white | Small and grey | Big and white | The first paragraph describes it. | It was brown, with one white ear
? c | What did the narrator notice about the lost dog? | *It did not have a collar. | It had a red and black collar. | It had a name on its collar. | It had two big white ears. | When the narrator saw the small brown dog in the street, it did not have a collar. | It did not have a collar.
? c | Where did they post the photo? | *In a neighbourhood group on the mother's phone | In a newspaper | On a tree | On a shop window | The third paragraph says so. | put it on the neighbourhood group on her phone.
? c | What was the dog's name? | *Peanut | Coco | Bella | Max | When the woman called that evening, she said the dog's name was Peanut. | the dog's name was Peanut.
? c | What did the children give the narrator to say thank you? | *A box of chocolates | A bottle of water | A new dog collar | A photo of Peanut | The children thanked the narrator many times and gave them a box of chocolates. | gave me a box of chocolates.

## Winter in Da Lat | TR
Da Lat is a city in the mountains in the south of Viet Nam. It is famous for its cool weather, flowers and pine trees. Last December, my family spent four days there.

In Ho Chi Minh City, it is always hot, so the weather in Da Lat was a big surprise for me. In the morning, it was only twelve degrees! I wore a jacket, a hat and gloves. In the afternoon, it was warmer, about twenty degrees.

We visited a flower garden with thousands of flowers in many colours. We also went to a strawberry farm. We picked strawberries and ate some of them. They were sweet and fresh.

In the evening, we went to the night market. We ate hot grilled sweet potatoes and drank hot soy milk. It was perfect in the cold weather.

I loved Da Lat. The air was fresh, and the city was quiet and beautiful. I want to go back next year.
? c | How many days did the family spend in Da Lat? | *four days | three days | two days | seven days | Last December, the narrator's family spent four days in Da Lat. | my family spent four days there.
? c | What was the temperature in the morning? | *Twelve degrees | Twenty degrees | Thirty degrees | Five degrees | The second paragraph says so. | In the morning, it was only twelve degrees!
? c | What did they pick at the farm? | *Strawberries | Apples | Flowers | Oranges | The third paragraph says so. | We picked strawberries
? c | What did they drink at the night market in Da Lat? | *Hot soy milk | Cold fruit juice | Iced milk coffee | Warm tea with honey | In the cold evening at the night market, they drank hot soy milk. | drank hot soy milk.
? c | What is Da Lat famous for? | *Cool weather, flowers and pine trees | Hot weather, beaches and big lakes | Wide rivers, old castles and snow | Busy markets, tall buildings and cars | Da Lat is famous for its cool weather, flowers and pine trees. | It is famous for its cool weather, flowers and pine trees.

## I love drawing | HS
My hobby is drawing. I started when I was six years old. Now I am twelve, and I draw almost every day.

I like drawing animals and people. My favourite animals to draw are cats and horses. Drawing horses is difficult, because their legs are long and thin. I practise a lot.

I usually draw with a pencil, but sometimes I use colour pencils or paint. My grandfather gave me a box of paints for my last birthday. It has twenty-four colours.

Every Saturday morning, I go to an art class at the culture centre. There are ten students in my class, and our teacher is a real artist. She shows us how to draw faces and how to use light and shadow.

Last month, I drew a picture of my cat sleeping in the sun. My teacher put it in a small exhibition at the culture centre. My family came to see it, and I was very proud. One day, I want to be an artist too.
? c | How old was the narrator when they started drawing? | *six | twelve | ten | eight | The narrator started their drawing hobby when they were six years old. | I started when I was six years old.
? c | Why is drawing horses difficult? | *Their legs are long and thin | They move a lot | They are very big | They are too small | The second paragraph explains. | because their legs are long and thin.
? c | Who gave the narrator a box of paints? | *The grandfather | The art teacher | The mother | The father | The third paragraph says so. | My grandfather gave me a box of paints for my last birthday.
? c | How many students are in the art class? | *Ten | Twenty | Six | Twelve | There are ten students in the narrator's Saturday morning art class. | There are ten students in my class
? c | Where did the art teacher put the narrator's picture of a cat? | *In a small exhibition | In an old book | In a big shop | In a school bag | The art teacher put the narrator's cat picture in a small exhibition at the culture centre. | My teacher put it in a small exhibition at the culture centre.

## A visit to the history museum | ED
On Thursday, my class visited the history museum in the city. We went there by bus with our two teachers.

The museum is in a big old building with yellow walls. It has five rooms. Each room shows a different time in history. In the first room, there were very old tools made of stone. Our guide said they were more than three thousand years old!

In another room, we saw old clothes, coins and pictures of kings and queens. My friend Mai liked the beautiful old dresses. I liked the old coins, because some of them had holes in the middle.

We could not touch anything, and we could not take photos with a flash. But we could draw pictures in our notebooks. I drew an old boat.

At the end, we had lunch in the museum garden. Then we went back to school. Our homework was to write about our favourite thing in the museum. I wrote about the coins.
? c | How did the class travel to the museum? | *by bus | by train | on foot | by bike | On Thursday, the class went to the history museum by bus with two teachers. | We went there by bus with our two teachers.
? c | How many rooms does the museum have? | *Five | Three | Ten | Eight | The second paragraph says so. | It has five rooms.
? c | What did Mai like? | *The old dresses | The stone tools | The coins | The pictures of kings | The third paragraph says so. | My friend Mai liked the beautiful old dresses.
? c | What was the rule about taking photos in the museum? | *Students could not use a flash. | Students could use a flash anytime. | Students could not draw pictures. | Students could touch old coins. | In the museum, students could not touch anything or take photos with a flash. | we could not take photos with a flash.
? c | What did the narrator write about for homework? | *The old coins | The stone tools | The old dresses | The old boat | For homework, the narrator wrote about their favourite thing, the old coins. | I wrote about the coins.

## Healthy food for children | HE
Children need good food to grow and to stay healthy. Here are some easy ideas for parents.

Breakfast is very important. A good breakfast gives children energy for school. Eggs, bread, milk and fruit are good choices. Try not to give children sweet cakes or sugary drinks in the morning.

Children should eat fruit and vegetables every day. They give us vitamins. Many children do not like vegetables, so make them fun. You can cut carrots into stars or make a face on the plate with vegetables.

Water is the best drink. Children should drink six to eight glasses of water every day, more when it is hot or when they play sport. Fizzy drinks have a lot of sugar, and they are bad for teeth.

Sweets and snacks are fine sometimes, but not every day. And try to eat together as a family. When parents eat healthy food, children often copy them.
? c | Why is breakfast important for children? | *It gives them energy for school | It helps them sleep | It makes them tall at once | It makes their homework easy | The second paragraph explains. | A good breakfast gives children energy for school.
? c | What idea does the text give to make vegetables fun? | *Cutting carrots into stars | Adding sugar | Hiding them in cakes | Eating them with ice cream | The third paragraph suggests it. | You can cut carrots into stars
? c | What is the best drink? | *water | fizzy cola | sweet soda | sugary juice | The text says water is the best drink for children. | Water is the best drink.
? c | What do fizzy drinks do to teeth? | *They are bad for teeth. | They are good for teeth. | They make teeth strong. | They clean your teeth. | Fizzy drinks have a lot of sugar, and they are bad for teeth. | they are bad for teeth.
? c | What do children often do when their parents eat healthy food? | *They often copy their parents. | They always ask for sweet cakes. | They never eat fruit or vegetables. | They only drink fizzy drinks. | When parents eat healthy food together as a family, children often copy them. | children often copy them.

## A busy family | PF
There are five people in my family: my father, my mother, my two brothers and me. Every person in our family is very busy.

My father is a bus driver. He starts work at six o'clock in the morning, so he leaves home very early. My mother works in a bank. She takes us to school before she goes to work.

My older brother, Long, is sixteen. He studies a lot, because he has big exams next year. In the evening, he also works in a café for three hours. My younger brother, Bao, is eight. He plays football after school every day.

I am twelve. After school, I have English lessons on Monday and Wednesday and piano lessons on Friday.

Because everybody is busy, we only have dinner together on Sunday. On Sunday evening, we cook together, eat and talk about our week. It is my favourite time of the week, and nobody uses a phone at the table.
? c | How many people are there in the family? | *five | four | six | three | There are five people in the family: two parents, two brothers and the narrator. | There are five people in my family
? c | What is the father's job? | *A bus driver | A bank worker | A teacher | A doctor | The second paragraph says so. | My father is a bus driver.
? c | Why does Long study a lot? | *He has big exams next year | He wants to work in a café | He likes books | He wants to be a teacher | The third paragraph explains. | because he has big exams next year.
? c | When does the narrator have piano lessons? | *On Friday | On Monday | On Wednesday | On Sunday | The narrator has English lessons on Monday and Wednesday and piano lessons on Friday. | piano lessons on Friday.
? c | When does the whole family have dinner together? | *Only on Sunday | Every evening | On Monday and Friday | Every Saturday night | Because everyone is so busy, the family only has dinner together on Sunday. | we only have dinner together on Sunday.

## The new student | ED
On Monday, a new student came to our class. Her name is Yuki, and she is from Japan. Her father has a new job in Viet Nam, so the family moved here last month.

Yuki speaks Japanese and English, but she does not speak Vietnamese yet. On her first day, she looked a little sad and quiet. Our teacher asked me to help her, because I speak English quite well.

I showed Yuki the school: the library, the canteen and the sports field. At lunch, she sat with me and my friends. She told us about her old school in Osaka. In Japan, students clean their classroom every day!

Now Yuki is learning Vietnamese. Every day, I teach her five new words. She can already say "hello", "thank you" and "delicious".

Yuki is very good at maths and drawing. Last week, she drew a picture of our class, and the teacher put it on the wall. I think Yuki is happy now.
? c | Where is Yuki from? | *Japan | Korea | China | Thailand | The first paragraph says so. | she is from Japan.
? c | Why did Yuki's family move? | *Her father has a new job in Viet Nam | They wanted a holiday | Her mother is a teacher | They wanted warmer weather | The first paragraph explains. | Her father has a new job in Viet Nam
? c | How well does Yuki speak Vietnamese? | *She does not speak it yet. | She speaks it very well. | She speaks it like a teacher. | She knows every Vietnamese word. | Yuki speaks Japanese and English, but she does not speak Vietnamese yet. | she does not speak Vietnamese yet.
? c | How many new words does the narrator teach Yuki every day? | *five | three | ten | two | Every day, the narrator teaches Yuki five new Vietnamese words. | Every day, I teach her five new words.
? c | How often did students clean their classroom in Yuki's old school in Japan? | *Every day | Once a week | Every Friday | Once a month | Yuki told her friends that students in Japan clean their classroom every day. | In Japan, students clean their classroom every day!

## My village | PT
I live in a small village near a river. About five hundred people live here. Most people are farmers. They grow rice and vegetables, and some families have fish ponds.

The village has one primary school, one small health centre and a market. The market is open every morning from five to ten o'clock. People sell vegetables, fish, meat and fruit there.

There is no big supermarket in the village. If people want to buy clothes or electronics, they go to the town. The town is fifteen kilometres away, and there is a bus three times a day.

In the evening, the village is very quiet. Children play near the river, and old people sit and talk under the big banyan tree near the school.

I love my village because the people are friendly and the air is clean. But when I finish school, I want to study in the city. Maybe one day I will come back and work here.
? c | About how many people live in the village? | *five hundred | fifteen | one hundred | three thousand | About five hundred people live in the narrator's small village. | About five hundred people live here.
? c | When is the market open? | *Every morning from five to ten | All day | Only at weekends | Every afternoon | The second paragraph says so. | The market is open every morning from five to ten o'clock.
? c | How far is the town? | *Fifteen kilometres | Five kilometres | Fifty kilometres | Ten kilometres | The third paragraph says so. | The town is fifteen kilometres away
? c | How many big supermarkets are in the village? | *There is no big supermarket. | There is one big supermarket. | There are two big supermarkets. | There are five big supermarkets. | There is no big supermarket in the village, so people go to town to shop. | There is no big supermarket in the village.
? c | Where do old people sit and talk in the evening? | *Under the big banyan tree | Inside the health centre | At the morning market | On a bus to the town | In the quiet evening, old people sit and talk under the big banyan tree. | old people sit and talk under the big banyan tree

## Sports day at school | HS
Every year in April, our school has a sports day. All the students go to the big field behind the school. Parents can come and watch.

This year, the weather was perfect: sunny but not too hot. The day started at eight o'clock with music and a parade. Each class had a team colour. My class was the green team.

There were many races. There was a running race, a sack race and a race with eggs on spoons. There was also a tug of war between the teachers and the oldest students. The students won, and everybody cheered!

I ran in the hundred-metre race. I came second. My best friend Lan came first. She is very fast. I was a little sad, but I got a silver medal, and my parents took a photo of me.

At the end of the day, the green team had the most points. We won a big cup! Our teacher bought us all cold drinks to say well done.
? c | When is sports day? | *In April | In June | In December | In September | The first paragraph says so. | Every year in April
? c | What colour was the narrator's team? | *green | blue | red | yellow | Each class had a team colour, and the narrator's class was the green team. | My class was the green team.
? c | Who won the tug of war? | *The students | The teachers | Nobody | The parents | The third paragraph says so. | The students won, and everybody cheered!
? c | Which place did the narrator get in the hundred-metre race? | *Second place | First place | Third place | Fourth place | Lan came first in the hundred-metre race, and the narrator came second. | I came second.
? c | What did the green team win at the end of the day? | *A big cup | A new football | A big cake | A small bag | The green team had the most points at the end of sports day and won a big cup. | We won a big cup!

## A camping trip | NW
Last month, my father and I went camping in a national park. It was my first time sleeping in a tent.

We drove for three hours to get there. We put up our tent near a small river. It was not easy! The wind was strong, and the tent moved a lot. After forty minutes, it was ready.

In the afternoon, we walked in the forest. We saw monkeys in the trees and a big blue butterfly. My father knows the names of many birds, and he taught me some of them.

In the evening, we made a small fire and cooked sausages and corn. Then we sat by the fire and looked at the stars. There were so many! In the city, I can only see a few stars.

At night, I heard strange noises outside the tent. I was a little scared, but my father said they were only frogs. In the morning, we swam in the river. The water was cold but clean.
? c | How long was the drive to the park? | *three hours | forty minutes | one hour | two hours | The narrator and their father drove for three hours to reach the national park. | We drove for three hours to get there.
? c | Why was it difficult to put up the tent? | *The wind was strong | It was raining | It was dark | The tent was broken | The second paragraph explains. | The wind was strong, and the tent moved a lot.
? c | What did they cook in the evening? | *Sausages and corn | Fish and rice | Noodles | Eggs and bread | The fourth paragraph says so. | cooked sausages and corn.
? c | What made the strange noises outside the tent at night? | *Frogs | Monkeys | Birds | Bears | The narrator felt scared at night, but the father said the noises were only frogs. | my father said they were only frogs.
? c | When did they swim in the river? | *In the morning | In the afternoon | In the evening | At night | In the morning after camping, they swam in the cold, clean river. | In the morning, we swam in the river.

## My first phone | TE
For my thirteenth birthday, my parents gave me my first phone. It is not new; it was my mother's old phone. But I was very happy.

My parents made some rules. I can use the phone for one hour a day after I finish my homework. I cannot use it at the dinner table. At night, the phone stays in the kitchen, not in my bedroom.

I use my phone to talk to my friends and my grandparents. My grandparents live in another city, so now I can video call them every Sunday. My grandmother always asks, "Are you eating well?"

I also use my phone to listen to music and to learn English with an app. Every day, I learn ten new words. I like the app because it has games.

At first, I thought the rules were too strict. But now I understand them. Some of my friends use their phones all night, and they are always tired at school.
? c | What kind of phone did the narrator get? | *The mother's old phone | A brand-new phone | The father's phone | A friend's old phone | The first paragraph says so. | it was my mother's old phone.
? c | How long can the narrator use the phone each day? | *one hour | two hours | thirty minutes | four hours | The parents' rule says the narrator can use the phone for one hour a day. | I can use the phone for one hour a day
? c | Where does the phone stay at night? | *In the kitchen | In the bedroom | At school | In the garden | At night, the phone stays in the kitchen and not in the narrator's bedroom. | At night, the phone stays in the kitchen, not in my bedroom.
? c | When does the narrator video call the grandparents? | *Every Sunday | Every evening | On birthdays | Every morning | The third paragraph says so. | now I can video call them every Sunday.
? c | What does the narrator say about the phone rules now? | *The narrator understands the rules. | The narrator does not understand them. | The narrator thinks they are still too strict. | The narrator uses the phone all night. | At first the narrator thought the rules were too strict, but now they understand them. | But now I understand them.

## The café on the corner | FD
There is a small café on the corner of my street. It is called Morning Sun. It opens at half past six every morning, and it is always busy before work and school.

The owner is a woman called Mrs. Thu. She is about fifty years old, and she makes very good coffee. Her son helps her at the weekend.

The café is small. There are only six tables inside, but there are more chairs outside on the pavement. Many people like to sit outside and watch the street.

The most popular drink is iced coffee with milk. It costs one dollar. Mrs. Thu also sells fruit juice, tea and fresh bread with eggs. On Sundays, she makes a special banana cake, and it is often sold out by ten o'clock.

My father goes to Morning Sun every morning before work. He drinks a coffee and reads the news. He says Mrs. Thu knows the name of every customer.
? c | What is the café called? | *Morning Sun | Sunny Day | Blue Sky | Corner Star | The small café on the corner of the narrator's street is called Morning Sun. | It is called Morning Sun.
? c | How many tables are inside? | *Six | Ten | Two | Four | The third paragraph says so. | There are only six tables inside
? c | What is the most popular drink? | *Iced coffee with milk | Fruit juice | Tea | Hot chocolate | The fourth paragraph says so. | The most popular drink is iced coffee with milk.
? c | When does Mrs. Thu make the special banana cake? | *On Sundays | Every day | On Mondays | On Fridays | Mrs. Thu only makes her special banana cake on Sundays. | On Sundays, she makes a special banana cake
? c | What does the narrator's father do while he drinks coffee at the café? | *He reads the news. | He makes banana cake. | He cleans the six tables. | He plays phone games. | Every morning before work, the father drinks a coffee and reads the news. | He drinks a coffee and reads the news.

## At the dentist | HE
I went to the dentist yesterday. I go twice a year, in January and in July. I do not really like the dentist, but my mother says it is important.

The dentist's name is Dr. Nam. He is friendly and he always tells jokes. First, he looked at my teeth with a small mirror. Then he cleaned them with a special brush. It made a loud noise, but it did not hurt.

"Your teeth are very good," he said, "but you have a small problem here." He showed me a tooth at the back. It had a small black spot. "You eat too many sweets," he said with a smile.

Dr. Nam fixed the tooth. It took fifteen minutes, and I was a little scared, but it was OK. He told me to brush my teeth two times a day, for two minutes each time, and to eat fewer sweets.

At the end, he gave me a sticker and a new toothbrush. I want to have healthy teeth, so I will listen to him.
? c | How often does the narrator go to the dentist? | *Twice a year | Once a month | Every week | Once a year | The first paragraph says so. | I go twice a year, in January and in July.
? c | What does Dr. Nam always do? | *Tell jokes | Give sweets | Sing songs | Read stories | The second paragraph says so. | he always tells jokes.
? c | What happened when Dr. Nam cleaned the teeth? | *It made a loud noise, but did not hurt. | It was very quiet and hurt a lot. | It made no noise, but it hurt a lot. | It took one hour and hurt very much. | Dr. Nam's special brush made a loud noise, but cleaning the teeth did not hurt. | It made a loud noise, but it did not hurt.
? c | How long did it take to fix the tooth? | *fifteen minutes | two minutes | thirty minutes | ten minutes | Dr. Nam fixed the tooth with the black spot in fifteen minutes. | It took fifteen minutes
? c | What did Dr. Nam give the narrator at the end? | *A sticker and a new toothbrush | A box of sweet cakes | A small mirror and a brush | Some medicine and a cup | At the end of the dentist visit, Dr. Nam gave the narrator a sticker and a new toothbrush. | he gave me a sticker and a new toothbrush.

## Planting trees at school | EN
Last Friday was a special day at our school. Every class planted a tree in the school garden.

Our teacher told us why trees are important. Trees give us shade on hot days, and they make the air clean. Birds and insects live in them too.

My class planted a small mango tree. First, we dug a big hole. It was hard work, because the ground was dry. Then we put the tree in the hole and covered the roots with soil. Finally, we gave it a lot of water.

Each class made a small sign with the class name and the date. Our sign says "Class 6A, March 2026". Every week, two students from our class must water the tree. This week, it is my turn with my friend Bao.

Our teacher says that in about four years, the tree will have mangoes. By then, we will be in high school, but we can come back and eat them!
? c | What did every class do last Friday? | *Planted a tree | Painted a wall | Cleaned the classroom | Visited a park | The first paragraph says so. | Every class planted a tree in the school garden.
? c | Which is a reason trees are important? | *They make the air clean | They make noise | They need a lot of water | They make the air dirty | The second paragraph explains. | they make the air clean.
? c | What was digging the hole like? | *It was hard work because the ground was dry. | It was very easy because the ground was wet. | It was very quick because the hole was small. | It was easy because the teacher dug it alone. | Digging the big hole for the tree was hard work because the ground was dry. | It was hard work, because the ground was dry.
? c | What kind of tree did the narrator's class plant? | *a mango tree | a pine tree | a banyan tree | an orange tree | The narrator's class planted a small mango tree in the school garden. | My class planted a small mango tree.
? c | When will the tree have mangoes? | *In about four years | Next Friday | In about four weeks | In about one month | Their teacher says the tree will grow mangoes in about four years. | in about four years, the tree will have mangoes.

## My grandmother | PF
My grandmother is seventy-five years old, but she is very active. She lives with my family, and everybody loves her.

Every morning, she gets up at five o'clock and goes to the park. She does exercise with a group of old women. They move slowly to music. My grandmother says it keeps her healthy.

After that, she goes to the market and buys fresh food. She is the best cook in our family. Her fish soup is famous! Many neighbours ask for her recipe, but she never tells them everything.

In the afternoon, she sleeps for one hour. Then she works in our small garden. She grows herbs, chillies and beautiful flowers.

In the evening, she tells me stories about her life. When she was young, there was no electricity in her village, and she walked two hours to school. I like her stories very much. She says I must study hard, because she did not have that chance.
? c | How old is the grandmother? | *seventy-five | fifty | sixty-five | eighty | The narrator's active grandmother is seventy-five years old. | My grandmother is seventy-five years old
? c | What does she do in the park? | *Exercise with a group to music | Sell vegetables | Read books | Ride a bicycle | The second paragraph explains. | She does exercise with a group of old women.
? c | What dish is she famous for? | *Fish soup | Fried rice | Spring rolls | Banana cake | The third paragraph says so. | Her fish soup is famous!
? c | What does the grandmother do when neighbours ask for her fish soup recipe? | *She never tells them everything. | She gives them the full recipe. | She only makes it at the market. | She never cooks soup at home. | Many neighbours ask for her famous fish soup recipe, but she never tells them everything. | she never tells them everything.
? c | How long did she walk to school when she was young? | *Two hours | One hour | Thirty minutes | Five minutes | When the grandmother was young, she walked two hours to get to school. | she walked two hours to school.

## Going to the cinema | HS
On Saturday, I went to the cinema with my two cousins. It was my cousin Lan's birthday, and her parents paid for the tickets.

The cinema is in the new shopping centre. We arrived at half past two, and the film started at three. Before the film, we bought popcorn and three cold drinks. The popcorn was very salty, but we ate all of it.

The film was an animated film about a little fox who wanted to find his family. It was funny and a little sad. At the end, the fox found his mother, and my cousin cried! The film was about one hour and forty minutes long.

The cinema was very cold, so I was happy I had a jacket. The seats were big and comfortable.

After the film, we walked around the shopping centre and looked at the shops. Then Lan's mother picked us up. We all agreed that it was a great film, and we want to see the next one together.
? c | Why did they go to the cinema? | *It was Lan's birthday | It was a holiday | The film was free | It was a school trip | The first paragraph explains. | It was my cousin Lan's birthday
? c | What time did the film start? | *three o'clock | half past two | four o'clock | two o'clock | They arrived at half past two, and the animated film started at three o'clock. | the film started at three.
? c | What was the film about? | *A little fox looking for his family | A dog in the city | Two children at school | A cat on a farm | The third paragraph says so. | a little fox who wanted to find his family.
? c | What was the cinema like inside? | *It was very cold. | It was very hot. | It was too warm. | It was not cold at all. | The cinema was very cold, so the narrator was happy to have a jacket. | The cinema was very cold
? c | What does the narrator say about the next film? | *They want to see it together. | They do not want to see it. | They want to watch it alone. | They already saw it yesterday. | They all thought the film was great and want to see the next one together. | we want to see the next one together.

## Shopping at the fish market | SH
My mother and I go to the fish market every Saturday morning. It is near the sea, and the fish there are very fresh.

We leave home at six o'clock, because the best fish are sold early. The market is noisy and wet. People shout the prices, and there are big boxes of ice everywhere.

There are many kinds of fish and seafood: big tuna, small silver fish, crabs, prawns and squid. My mother always buys from the same woman. Her name is Mrs. Lien, and she gives us a good price.

Last Saturday, my mother bought two kilos of prawns and one big fish. The prawns cost ten dollars a kilo. The fish cost eight dollars. Mrs. Lien cleaned the fish for us.

I like the fish market, but I do not like the smell! After shopping, we always have a bowl of noodle soup at a small stall near the market. Then we go home and put the fish in the fridge.
? c | When do they go to the fish market? | *Every Saturday morning | Every Sunday afternoon | Every day | Every Friday evening | The first paragraph says so. | every Saturday morning.
? c | Why do they leave home at six o'clock? | *The best fish are sold early | The market closes at seven | It is cooler | The market is quiet then | The second paragraph explains. | because the best fish are sold early.
? c | How much did the prawns cost per kilo? | *ten dollars | eight dollars | two dollars | six dollars | Last Saturday, the prawns at Mrs. Lien's stall cost ten dollars a kilo. | The prawns cost ten dollars a kilo.
? c | Who cleaned the fish for the narrator and their mother? | *Mrs. Lien | The narrator | The narrator's mother | A cook at the stall | Mrs. Lien sold them the big fish and cleaned it for them. | Mrs. Lien cleaned the fish for us.
? c | How does the narrator feel about the smell of the fish market? | *The narrator does not like it. | The narrator loves the smell. | The narrator thinks it is nice. | The narrator smells nothing there. | The narrator likes visiting the fish market, but does not like the smell. | I do not like the smell!

## The flower festival | DL
Every year in January, our city has a flower festival. It is one of the most popular events of the year, and thousands of people visit it.

The festival is in the big park in the city centre. There are flowers everywhere: red, yellow, pink, white and purple. Some flowers are made into big shapes, like animals, hearts and even a train!

Many people come to take photos. They wear their best clothes, and some young women wear traditional dresses. It is very crowded at the weekend, so my family always goes on a weekday evening, when it is quieter.

At night, the park is beautiful, because there are lights in the trees. There is also music, and people sell food and drinks.

This year, my favourite thing was a big peacock made of thousands of flowers. Its tail was blue and green. My little sister wanted to touch it, but my mother said no. The festival lasts for ten days.
? c | When is the flower festival? | *In January | In April | In August | In May | The first paragraph says so. | Every year in January
? c | Where is the festival? | *In the big park in the city centre | At the beach | In a school | In a museum | The second paragraph says so. | The festival is in the big park in the city centre.
? c | When does the narrator's family always go to the flower festival? | *On a weekday evening | At the weekend | Every Sunday morning | On Saturday afternoon | It is too crowded at the weekend, so the family always goes on a weekday evening. | my family always goes on a weekday evening
? c | What was the narrator's favourite thing this year? | *a big peacock made of flowers | a long train made of flowers | a red heart made of flowers | a small rabbit made of flowers | This year, the narrator's favourite thing was a big peacock made of thousands of flowers. | my favourite thing was a big peacock made of thousands of flowers.
? c | How many days does the flower festival last? | *Ten days | Two days | Seven days | Thirty days | The popular flower festival in the city centre lasts for ten days. | The festival lasts for ten days.

## My morning routine | DL
I am a student, and my mornings are always busy. Here is my routine on school days.

My alarm rings at six o'clock. I do not like getting up early, so I usually stay in bed for five more minutes. Then I get up, wash my face and brush my teeth.

At a quarter past six, I put on my school uniform. My uniform is a white shirt and dark blue trousers. Then I go to the kitchen. My mother makes breakfast for the family. I usually eat bread with eggs and drink a glass of milk.

After breakfast, I check my school bag. I make sure I have all my books, my pens and my homework. Once I forgot my maths homework, and my teacher was not happy!

At a quarter to seven, my father takes me to school on his motorbike. The trip takes fifteen minutes. School starts at seven o'clock, so I always have a few minutes to talk with my friends before class.
? c | What time does the alarm ring? | *six o'clock | seven o'clock | a quarter past six | a quarter to seven | On school days, the narrator's alarm rings at six o'clock. | My alarm rings at six o'clock.
? c | What does the school uniform look like? | *A white shirt and dark blue trousers | A blue shirt and black trousers | A red T-shirt | A yellow shirt and grey trousers | The third paragraph says so. | My uniform is a white shirt and dark blue trousers.
? c | What does the narrator usually have for breakfast? | *Bread with eggs and milk | Rice and soup | Noodles | Cake and juice | The third paragraph says so. | I usually eat bread with eggs and drink a glass of milk.
? c | What did the narrator forget to put in their school bag once? | *Their maths homework | Their white shirt | Their bread and eggs | Their glass of milk | The narrator once forgot their maths homework, and their teacher was not happy. | Once I forgot my maths homework
? c | How does the narrator get to school? | *By motorbike | On foot | By bus | By bike | At a quarter to seven, the narrator's father takes them to school on his motorbike. | my father takes me to school on his motorbike.

## My piggy bank | MS
When I was eight, my grandfather gave me a piggy bank. It is pink and made of plastic, and it has a small hole on its back for coins.

Every week, my parents give me some pocket money. I can spend some of it, but I always put half of it in my piggy bank. Sometimes my grandparents give me money for my birthday or at Tet, and I put it in the piggy bank too.

Last year, I wanted to buy a new skateboard. It cost forty dollars. I saved my money for six months. Every month, I opened the piggy bank and counted the money. It was slow, but I did not give up.

In December, I finally had forty dollars. I went to the sports shop with my father and bought the skateboard. I was so proud, because I bought it with my own money.

Now I am saving for a new bike. It will take a long time, but I know I can do it.
? c | Who gave the narrator the piggy bank? | *The grandfather | The father | The mother | The grandmother | The first paragraph says so. | my grandfather gave me a piggy bank.
? c | How much of the pocket money does the narrator save? | *Half | All of it | None | Almost all of it | The second paragraph says so. | I always put half of it in my piggy bank.
? c | How much did the skateboard cost? | *forty dollars | six dollars | twenty dollars | ten dollars | The new skateboard at the sports shop cost forty dollars. | It cost forty dollars.
? c | Who paid for the new skateboard? | *The narrator | The narrator's father | The narrator's grandfather | The narrator's mother | The narrator saved for six months and bought the skateboard with their own money. | because I bought it with my own money.
? c | What is the narrator saving money for now? | *A new bike | A new skateboard | A new phone | A piggy bank | After buying the skateboard, the narrator is now saving money for a new bike. | Now I am saving for a new bike.
"""

PASSAGES["A2"] = """
## A summer at the camp | WK
Last summer, I worked as a helper at a children's camp in the mountains. I was seventeen, and it was my first real job.

The camp was for children between eight and twelve years old. There were sixty children and twelve helpers. Each helper looked after a group of five children. My group was five boys who were all ten years old. They were noisy and full of energy, but they were also very funny.

Every day started at seven o'clock with breakfast. Then we did activities: swimming in the lake, climbing, painting and making things from wood. In the evening, we sat around a fire, sang songs and told stories.

The job was harder than I expected. I was tired every night, and I had to be patient when the boys argued. One boy was homesick for the first three days and cried every night. I talked to him a lot, and by the end of the week he was the happiest child in the group.

I earned some money, but the best thing was the experience. I learned how to work in a team and how to solve problems quickly. I am going to work at the camp again next summer.
? c | How old were the boys in the narrator's group? | *Ten | Eight | Twelve | Eleven | The second paragraph says so. | five boys who were all ten years old.
? c | How many helpers were there? | *Twelve | Sixty | Five | Seventeen | The passage says there were sixty children and twelve helpers. | There were sixty children and twelve helpers.
? c | How hard was the job for the narrator? | *Harder than the narrator expected | Easier than the narrator expected | As easy as the narrator expected | Less tiring than the narrator expected | The narrator says the job was harder than expected. | The job was harder than I expected.
? c | What happened to the homesick boy? | *He became the happiest child in the group | He went home early | He changed groups | He stayed sad all week | The fourth paragraph explains. | he was the happiest child in the group.
? c | What is the narrator going to do next summer? | *Work at the camp again | Look for a different job | Stay at home all summer | Go to the beach with friends | The narrator plans to work at the camp again next summer. | I am going to work at the camp again next summer.

## My balcony garden | HS
Six months ago, I started a new hobby: gardening. I live in a small flat on the fifth floor, so I don't have a garden. But I have a balcony, and it gets sun all afternoon.

At first, I didn't know anything about plants. I bought three plants from the market: basil, mint and a small tomato plant. The basil and mint grew very quickly, but the tomato plant died after two weeks. I gave it too much water.

Then I watched some videos online and read a book from the library. I learned that every plant needs different amounts of water and sun. Now I check the soil with my finger before I water the plants.

Today, I have fifteen pots on my balcony. I grow herbs, chillies, lettuce and some flowers. Last month, I picked my first tomatoes from a new plant. They were small, but they tasted better than the tomatoes in the supermarket.

Gardening helps me relax after work. I spend about thirty minutes on my balcony every evening. My neighbours sometimes ask me for advice, and I give them herbs. It is a great way to meet people.
? c | Why doesn't the narrator have a garden? | *The narrator lives in a flat on the fifth floor | The narrator lives in the city centre | The narrator has no time | The narrator doesn't like plants | The first paragraph explains. | I live in a small flat on the fifth floor
? c | Why did the first tomato plant die? | *It got too much water | It got too little sun | It was too cold | It got too little water | The second paragraph explains. | I gave it too much water.
? c | How many pots are on the balcony today? | *Fifteen | Three | Five | Thirty | The narrator now has fifteen pots on the balcony. | Today, I have fifteen pots on my balcony.
? c | How did the narrator's tomatoes taste? | *Better than supermarket tomatoes | Worse than supermarket tomatoes | The same as supermarket tomatoes | Not as fresh as supermarket tomatoes | The narrator's tomatoes tasted better than those in the supermarket. | they tasted better than the tomatoes in the supermarket.
? c | Besides advice, what does the narrator give to neighbours? | *Herbs | Tomatoes | Chillies | Flowers | The narrator gives herbs to neighbours. | I give them herbs.

## The day I missed the bus | TP
Last Monday was a terrible morning. My alarm didn't ring, because I forgot to charge my phone. I woke up at a quarter to eight, and my first class started at eight thirty.

I got dressed quickly and ran out of the house without breakfast. When I arrived at the bus stop, I saw my bus leaving. The next bus was in twenty minutes, so I decided to walk.

It was raining, and I didn't have an umbrella. After ten minutes, I was wet and cold. Then a car stopped next to me. It was my classmate Duc and his father. "Get in!" Duc said. "We're going to school too."

I arrived at school at twenty-five past eight, five minutes before class. I was wet, but I was on time. My teacher looked at me and smiled. She lent me a towel from the staff room.

That evening, I bought a cheap alarm clock. Now I don't need my phone to wake up, and I always have an umbrella in my bag.
? c | Why didn't the alarm ring? | *The phone wasn't charged | The alarm was broken | The narrator turned it off | The narrator forgot to set it | The first paragraph explains. | because I forgot to charge my phone.
? c | How long was the wait for the next bus? | *Twenty minutes | Ten minutes | Five minutes | Thirty minutes | The passage says the next bus was in twenty minutes. | The next bus was in twenty minutes
? c | Who gave the narrator a lift? | *A classmate and his father | A teacher | A neighbour | A taxi driver | The third paragraph explains. | It was my classmate Duc and his father.
? c | When did the narrator arrive at school? | *Five minutes before class | Five minutes after class started | Twenty minutes after class started | Half an hour before class | The narrator arrived at school five minutes before class started. | five minutes before class.
? c | What did the narrator buy that evening? | *A cheap alarm clock | An expensive alarm clock | A new mobile phone | A digital watch | That evening, the narrator bought a cheap alarm clock. | That evening, I bought a cheap alarm clock.

## Life in a big city | PT
Two years ago, my family moved from a small town to Ho Chi Minh City. My father got a new job there. At first, I didn't like the city at all.

Everything was different. In my town, I walked everywhere, and the streets were quiet. In the city, there were thousands of motorbikes, and the noise never stopped. The air was not as clean, and the summer felt hotter. I missed my old friends, too.

But slowly, I started to enjoy city life. There are many things to do here. There are cinemas, museums, big libraries and parks. On weekends, I go to English clubs where I can practise speaking with people from other countries.

The food is another good thing. There are restaurants from all over the world. Last month, I tried Indian food for the first time, and now it is one of my favourites.

I still miss my town sometimes, and I visit my grandparents there every summer. But now I think the city is my home. There are more opportunities here, and I have made many new friends.
? c | Why did the family move to the city? | *The father got a new job | The narrator started university | The town was too expensive | The grandparents lived there | The first paragraph explains. | My father got a new job there.
? c | How did the narrator feel about the city at first? | *The narrator did not like it at all. | The narrator liked it very much. | The narrator loved the quiet streets. | The narrator felt at home right away. | At first, the narrator did not like the city at all. | At first, I didn't like the city at all.
? c | Where does the narrator practise speaking English? | *At English clubs | At school only | With grandparents | At home with parents | The third paragraph says so. | I go to English clubs
? c | What food did the narrator try for the first time last month? | *Indian food | Chinese food | Japanese food | Italian food | Last month, the narrator tried Indian food for the first time. | I tried Indian food for the first time
? c | When does the narrator visit their grandparents? | *Every summer | Every winter | Every weekend | Every month | The narrator visits their grandparents every summer. | I visit my grandparents there every summer.

## An email to a hotel | TR
Dear Sir or Madam,

I would like to book a room at your hotel for my family. We are planning to visit Hoi An next month, from the twelfth to the fifteenth of June. That is three nights.

There are four of us: my husband, me and our two children. Our son is nine, and our daughter is five. Do you have a family room with one big bed and two small beds? If not, two rooms next to each other would also be fine.

I have some questions. Is breakfast included in the price? Is there a swimming pool? Our children love swimming. Also, we are arriving by train, and the station is quite far from the town. Can you help us book a taxi from the station?

Finally, could you tell me the total price for three nights? We would like to pay by credit card when we arrive.

I look forward to hearing from you.

Best regards,
Nguyen Thi Mai
? c | How many nights does Mai want to stay? | *Three nights | Two nights | Four nights | Five nights | Mai wants to stay for three nights in June. | That is three nights.
? c | How old is Mai's daughter? | *Five | Nine | Seven | Six | The second paragraph says so. | our daughter is five.
? c | What would be acceptable if there is no family room? | *Two rooms next to each other | One small room | A room in another hotel | Two rooms on different floors | The second paragraph says so. | two rooms next to each other would also be fine.
? c | How is the family arriving in Hoi An? | *By train | By plane | By bus | By car | Mai writes that the family is arriving by train. | we are arriving by train
? c | How and when does Mai want to pay? | *By credit card when they arrive | In cash when they arrive | By credit card before arriving | In cash when they leave | Mai wants to pay by credit card when they arrive at the hotel. | We would like to pay by credit card when we arrive.

## My grandparents' village, then and now | PF
My grandparents have lived in the same village for more than fifty years. When I visit them, they often tell me how much the village has changed.

When they were young, there was no electricity. In the evening, people used oil lamps, and everyone went to bed early. There was no road, only a narrow path, and the nearest town was a three-hour walk away. Children helped their parents in the rice fields after school.

Today, the village is very different. Every house has electricity, and most families have a television and a motorbike. A new road connects the village to the town, and the trip takes only twenty minutes. There is a modern school and a small health centre.

But some things have not changed. People still grow rice, and neighbours still help each other. When someone builds a house or has a wedding, everyone comes to help.

My grandmother says life is easier now, but she misses the quiet evenings. "We talked more when there was no television," she says. I think she is right.
? c | How long have the grandparents lived in the village? | *More than fifty years | About twenty years | About three years | Less than ten years | The grandparents have lived in the same village for more than fifty years. | for more than fifty years.
? c | What did people use in the evening in the past? | *Oil lamps | Electric lights | Candles only | Battery lamps | The second paragraph says so. | people used oil lamps
? c | How long does the trip to town take now? | *Twenty minutes | Three hours | One hour | Forty minutes | The third paragraph says so. | the trip takes only twenty minutes.
? c | What is still true about neighbours in the village today? | *They still help each other. | They no longer help each other. | They never go to weddings now. | They only help when paid. | Even today, neighbours in the village still help each other. | neighbours still help each other.
? c | What does the grandmother miss about the past? | *The quiet evenings | The oil lamps | The narrow paths | The three-hour walks | The grandmother misses the quiet evenings without television. | she misses the quiet evenings.

## How I learned to cook | FD
Until I was twenty, I couldn't cook at all. My mother always cooked for the family, and I only knew how to make instant noodles. Then I moved to another city for university, and I had a problem.

For the first month, I ate in cheap restaurants every day. It was expensive, and the food was often too oily. I gained three kilos and spent most of my money. I knew I had to learn to cook.

I started with simple dishes. I called my mother every evening, and she explained her recipes step by step. My first dish was an omelette. It was a little burnt, but I ate it anyway.

After a few weeks, I could cook rice, vegetables and simple soups. Then I tried more difficult dishes, like braised pork with eggs. I made mistakes, but each time the food was better.

Now I cook almost every day, and I spend half as much money on food. My friends often come to my flat for dinner. Cooking has become one of my favourite activities, and my mother is very proud of me.
? c | What was the only thing the narrator could make before? | *Instant noodles | Fried rice | Omelettes | Braised pork | The first paragraph says so. | I only knew how to make instant noodles.
? c | How many kilos did the narrator gain? | *Three kilos | Two kilos | Five kilos | Ten kilos | The narrator gained three kilos while eating in cheap restaurants. | I gained three kilos
? c | How did the narrator learn recipes? | *By calling the mother every evening | By taking a cooking class | By watching TV | By reading a cookbook | The third paragraph explains. | I called my mother every evening
? c | What was the narrator's first omelette like? | *It was a little burnt. | It was completely perfect. | It was too oily to eat. | It was uncooked inside. | The narrator's first omelette was a little burnt. | It was a little burnt
? c | How much does the narrator spend on food now compared to before? | *Half as much money | Twice as much money | The same amount of money | Almost all their money | Now the narrator cooks and spends half as much money on food. | I spend half as much money on food.

## A weekend in the countryside | NW
Last weekend, my friends and I left the city and went to the countryside. We wanted a break from work and traffic.

We stayed in a small homestay near a river. The owner was a friendly farmer called Mr. Tam. His house was made of wood, and it had a big garden with fruit trees. We slept on mats on the floor, under mosquito nets.

On Saturday, Mr. Tam took us to his rice fields. He showed us how to plant rice. It looked easy, but it was very hard! Our backs hurt after only thirty minutes, and our feet were covered in mud. Mr. Tam laughed and said we did well for city people.

In the afternoon, we rode bicycles along the river and swam in a quiet place. In the evening, Mr. Tam's wife cooked dinner with vegetables from the garden and fish from the river. It was simple but delicious.

On Sunday morning, we woke up to the sound of birds, not motorbikes. We felt relaxed and happy. We are planning to go back in the autumn.
? c | Why did the friends go to the countryside? | *To get a break from work and traffic | To visit family | To buy land | To look for a new job | The first paragraph explains. | We wanted a break from work and traffic.
? c | What was Mr. Tam's house made of? | *Wood | Stone | Bricks | Metal | The second paragraph says so. | His house was made of wood
? c | What was planting rice like for the friends? | *It was very hard. | It was very easy. | It was clean and relaxing. | It was quick after thirty minutes. | Planting rice looked easy, but it was very hard for the friends. | It looked easy, but it was very hard!
? c | Where did the fish for dinner come from? | *From the river | From the garden | From the market | From the city | Mr. Tam's wife cooked fish from the river for dinner. | fish from the river.
? c | When are the friends planning to go back? | *In the autumn | In the spring | In the winter | Next weekend | The friends are planning to go back to the countryside in the autumn. | We are planning to go back in the autumn.

## A school exchange | ED
In March, our school had an exchange with a school in Australia. Fifteen Australian students came to our city for two weeks, and each one stayed with a Vietnamese family.

My family hosted a girl called Chloe. She was fourteen, the same age as me. On the first day, she was shy and tired after the long flight. But after a few days, she was more relaxed and talked a lot.

Chloe came to my school with me every day. She joined my English and art classes, and she also learned some Vietnamese words. Our classmates loved her, and she taught us some Australian songs.

At the weekends, my parents took us to the beach and to a traditional village. Chloe tried many Vietnamese dishes. She loved spring rolls, but she didn't like durian at all! She said it smelled terrible.

When Chloe left, we both cried at the airport. We still message each other every week. Next year, I am going to Australia to stay with her family. I'm already very excited.
? c | How many Australian students came? | *Fifteen | Fourteen | Twelve | Eighteen | Fifteen Australian students came to the narrator's city. | Fifteen Australian students came to our city
? c | How old was Chloe? | *Fourteen | Fifteen | Twelve | Sixteen | The second paragraph says so. | She was fourteen, the same age as me.
? c | What did Chloe teach the classmates? | *Some Australian songs | How to surf | English grammar | Some Australian dances | The third paragraph says so. | she taught us some Australian songs.
? c | How did Chloe feel about durian? | *She didn't like it at all. | She loved it very much. | She liked it more than spring rolls. | She thought it smelled sweet. | Chloe didn't like durian at all and said it smelled terrible. | she didn't like durian at all!
? c | What is the narrator going to do next year? | *Go to Australia to stay with Chloe's family | Host fifteen students from Australia | Move to another city in Viet Nam | Go to the beach with Australian classmates | Next year, the narrator is going to Australia to stay with Chloe's family. | Next year, I am going to Australia to stay with her family.

## The wrong size | SH
Last month, I bought a pair of trainers online. They were on sale for forty dollars, half the normal price. I chose my usual size and paid by card.

The trainers arrived after five days. I was excited, but when I tried them on, they were too small. The size on the box was correct, but this brand makes small shoes.

I went to the website and read the return policy. I could return the shoes within thirty days, but they had to be clean and in the original box. I put them back in the box and took the parcel to the post office. Sending them back cost me three dollars.

A week later, I still didn't have my money. I wrote an email to the shop. The next day, a man called me. He said sorry and told me there was a problem with their system. He sent my money back the same day and gave me a ten percent discount for my next order.

I learned a lesson: before buying shoes online, always read the reviews about the size.
? c | How much did the trainers cost? | *Forty dollars | Eighty dollars | Three dollars | Ten dollars | The trainers were on sale for forty dollars. | They were on sale for forty dollars
? c | What was the problem with the trainers? | *They were too small | They were the wrong colour | They were damaged | They were too big | The second paragraph explains. | they were too small.
? c | What did the return policy require? | *Clean shoes in the original box | A photo of the shoes | A visit to the shop | A phone call to the shop | The third paragraph says so. | they had to be clean and in the original box.
? c | How much did it cost to return the trainers? | *Three dollars | Nothing, it was free | Ten dollars | Forty dollars | Sending the trainers back at the post office cost three dollars. | Sending them back cost me three dollars.
? c | What did the shop give the narrator for the next order? | *A ten percent discount | A fifty percent discount | A free pair of trainers | A free box of shoes | The shop gave the narrator a ten percent discount for the next order. | gave me a ten percent discount for my next order.

## A healthier me | HE
A year ago, I felt tired all the time. I worked in an office for nine hours a day, I ate fast food for lunch, and I never did any exercise. I decided to make some changes.

First, I started walking to work. It takes thirty-five minutes, but it is better than sitting on a crowded bus. In the beginning, my legs hurt, but after two weeks it felt easy.

Second, I changed my lunch. Instead of fast food, I take food from home. I usually have rice, vegetables and some chicken or tofu. It is cheaper and much healthier.

Third, I go to bed earlier. Before, I watched videos on my phone until one o'clock in the morning. Now I put my phone away at ten thirty and read a book instead.

The results are amazing. I have more energy, I sleep better, and I have lost five kilos. My friends say I look happier. The changes were small, but together they made a big difference.
? c | How many hours a day did the narrator work in the office? | *Nine hours | Five hours | Eight hours | Ten hours | The narrator worked in an office for nine hours a day. | I worked in an office for nine hours a day
? c | How long does the walk to work take? | *Thirty-five minutes | Fifteen minutes | One hour | Twenty minutes | The second paragraph says so. | It takes thirty-five minutes
? c | How did walking to work feel at the beginning? | *The narrator's legs hurt. | It felt easy from the first day. | It took over an hour each day. | It felt painful for two whole months. | In the beginning, the narrator's legs hurt, though it got easy after two weeks. | In the beginning, my legs hurt
? c | What does the narrator do instead of watching videos at night? | *Reads a book | Goes for a run | Listens to music | Watches television | The fourth paragraph says so. | Now I put my phone away at ten thirty and read a book instead.
? c | How much weight has the narrator lost? | *Five kilos | Two kilos | Three kilos | Ten kilos | The narrator has lost five kilos since making these healthy changes. | I have lost five kilos.

## The best present | PF
When I was ten, I really wanted a computer game for my birthday. All my friends had it, and I talked about it every day. My parents said it was too expensive.

On my birthday, I opened my present from my parents. It was not the game. It was a big box with a telescope inside. I was very disappointed, and I didn't say thank you. My father looked sad, but he didn't say anything.

That night, he took me to the roof of our building. He set up the telescope and showed me the moon. I couldn't believe it. I could see mountains and big holes on the moon! Then he showed me Jupiter and four of its moons. They looked like tiny stars next to it.

After that night, we looked at the sky together every clear evening. My father bought a book about stars, and we learned the names of many of them.

Now I am studying science at university, and I still have that telescope. It was the best present I ever got, even if I didn't know it at first.
? c | What did the narrator want for the tenth birthday? | *A computer game | A telescope | A bike | A book about stars | The first paragraph says so. | I really wanted a computer game for my birthday.
? c | How did the narrator react when opening the birthday present? | *The narrator didn't say thank you. | The narrator thanked their parents right away. | The narrator smiled and felt very excited. | The narrator asked to play a game with friends. | The narrator was disappointed with the telescope and did not say thank you. | I didn't say thank you.
? c | Where did the father set up the telescope? | *On the roof of the building | In the garden | At school | In the park | The third paragraph says so. | he took me to the roof of our building.
? c | How many of Jupiter's moons did they see? | *Four | Two | Six | Ten | Through the telescope, they saw Jupiter and four of its moons. | Jupiter and four of its moons.
? c | What is the narrator studying at university now? | *Science | History | Medicine | English | The narrator is now studying science at university. | Now I am studying science at university

## Saturdays at the animal shelter | AN
Every Saturday morning, I volunteer at an animal shelter on the edge of the city. The shelter looks after about eighty dogs and forty cats. Most of them were found on the street, and some were given away by owners who couldn't keep them.

I started volunteering six months ago. On my first day, I was nervous, because some of the dogs barked a lot. But the staff explained that most dogs are just scared, not dangerous.

My main job is walking the dogs. Each dog needs to go out at least once a day, and there are not enough staff. I also clean the cages and give the animals fresh water. It is hard work, and my clothes are always dirty when I go home!

The best part is when an animal finds a new home. Last month, a family adopted an old dog called Bim. He was at the shelter for two years, and nobody wanted him because he was old. When the family took him home, all the volunteers were happy and some of us cried.

The shelter always needs more volunteers. If you love animals, it is a great way to help.
? c | How many dogs does the shelter look after? | *About eighty | About forty | About twenty | About sixty | The animal shelter looks after about eighty dogs. | about eighty dogs and forty cats.
? c | Why was the narrator nervous on the first day? | *Some dogs barked a lot | The narrator was late | It was raining | The staff were unfriendly | The second paragraph explains. | some of the dogs barked a lot.
? c | What is the narrator's main job? | *Walking the dogs | Feeding the cats | Answering the phone | Buying food for the shelter | The third paragraph says so. | My main job is walking the dogs.
? c | How long was Bim at the shelter? | *Two years | Two months | Six months | Two weeks | Bim lived at the shelter for two years before a family adopted him. | He was at the shelter for two years
? c | What does the last paragraph say the shelter always needs? | *More volunteers | Fewer volunteers | More street dogs | Fewer adopters | The passage says the shelter always needs more volunteers. | The shelter always needs more volunteers.

## My first job at a supermarket | WK
When I was eighteen, I got my first job. I worked at a supermarket near my house three evenings a week and on Saturdays.

On my first day, the manager showed me how to use the cash register. It looked easy, but there were so many buttons! I was very slow, and a long line of customers waited at my till. One old man was angry because I made a mistake with his change. I said sorry and fixed it, but I felt terrible.

My colleague Hanh helped me a lot. She had worked there for three years, and she knew everything. She told me, "Don't worry. Everybody is slow on the first day."

After a few weeks, I was much faster. I also learned to put products on the shelves, check prices and help customers find things. I liked talking to the regular customers, especially an old woman who came every evening to buy bread and milk.

I worked at the supermarket for one year. The money helped me pay for my driving lessons. But more importantly, the job taught me to be patient and polite, even when I was tired.
? c | When did the narrator work? | *Three evenings a week and on Saturdays | Every morning | Only on Sundays | Every afternoon | The first paragraph says so. | three evenings a week and on Saturdays.
? c | Why was the old man angry? | *The narrator made a mistake with his change | The supermarket had no bread | He waited too long outside | The prices were too high | The second paragraph explains. | because I made a mistake with his change.
? c | How long had Hanh worked there? | *Three years | One year | Two years | Six months | Hanh had already worked at the supermarket for three years. | She had worked there for three years
? c | How long did the narrator work at the supermarket? | *One year | Two years | Three years | Six months | The narrator worked at the supermarket for one year. | I worked at the supermarket for one year.
? c | What did the money from the job help the narrator pay for? | *Driving lessons | English classes | University fees | A new car | The money helped the narrator pay for driving lessons. | The money helped me pay for my driving lessons.

## The neighbours upstairs | HF
I live in a flat on the third floor. For two years, everything was quiet. Then, last spring, a young couple moved into the flat above mine.

At first, there were no problems. But soon the noise started. Every evening, they moved furniture and walked around in hard shoes. On Fridays, they had parties with loud music until two o'clock in the morning. I couldn't sleep, and I was tired at work.

I didn't know what to do. I didn't want to have a fight with them. My friend told me to write a polite note, so I did. I explained that the noise was a problem for me and asked them to be quieter after eleven o'clock.

The next day, the couple knocked on my door. They were very embarrassed. They didn't know the floors were so thin. They said sorry and gave me a box of cakes. They also bought soft rugs for their floor.

Now we are friends. Last month, they invited me to their party, and I went! The music finished at eleven.
? c | Which floor does the narrator live on? | *The third floor | The first floor | The second floor | The fourth floor | The narrator lives in a flat on the third floor. | I live in a flat on the third floor.
? c | Until what time were the parties on Fridays? | *Two o'clock in the morning | Midnight | Eleven o'clock | Ten o'clock | The second paragraph says so. | until two o'clock in the morning.
? c | What did the narrator do about the noise? | *Wrote a polite note | Called the police | Moved out | Had an argument with them | The third paragraph explains. | I explained that the noise was a problem for me
? c | What did the couple say about the floors? | *They didn't know the floors were so thin. | They knew the floors were very thin. | They thought the narrator liked loud music. | They said the building was too quiet. | The couple didn't know the floors were so thin until they got the note. | They didn't know the floors were so thin.
? c | What did the neighbours buy for their floor? | *Soft rugs | Hard shoes | New chairs | Plastic mats | The neighbours bought soft rugs to make their floor quieter. | They also bought soft rugs for their floor.

## My first concert | HS
Last month, I went to my first big concert. My favourite band was playing in our city, and my sister bought tickets for my sixteenth birthday.

The concert was in the national stadium, which holds about forty thousand people. We arrived two hours early, because we wanted to stand near the stage. There was already a very long line outside.

At eight o'clock, the lights went off and everybody screamed. Then the band came on stage. The music was so loud that I could feel it in my chest. The singer talked to the audience in Vietnamese, and everybody cheered. They played for two hours, and I knew the words to almost every song.

The best moment was the last song. Everyone turned on the lights on their phones, and the stadium looked like a sky full of stars. I will never forget it.

After the concert, the buses were very crowded, so we walked home. It took one hour, and my feet hurt. But I didn't care. It was the best night of my life.
? c | Who bought the tickets? | *The narrator's sister | The narrator | The parents | A friend from school | The first paragraph says so. | my sister bought tickets for my sixteenth birthday.
? c | About how many people does the stadium hold? | *Forty thousand | Sixteen thousand | Twenty thousand | Two thousand | The national stadium holds about forty thousand people. | which holds about forty thousand people.
? c | Why did they arrive early? | *To stand near the stage | To buy food | To meet the band | To find good seats | The second paragraph explains. | because we wanted to stand near the stage.
? c | How long did the band play? | *Two hours | One hour | Three hours | Half an hour | The band played for two hours during the concert. | They played for two hours
? c | How did the narrator and their sister get home after the concert? | *They walked home. | They took a bus. | They rode bikes. | They took a taxi. | Because the buses were very crowded, they walked home. | so we walked home.

## Free things to do in our city | PT
Visiting a city can be expensive, but there are many free things to do in our city. Here are some ideas.

The city park is a great place to start. In the morning, you can watch people doing exercise, dancing and playing badminton. On Sundays, there is free music near the lake from four to six in the afternoon.

The old market is free to enter, and it is full of colour and life. Even if you don't buy anything, it is interesting to walk around and see the fruit, flowers and street food. Go early in the morning, when it is busiest.

Many museums are free on the first Sunday of every month. The art museum has paintings by famous Vietnamese artists, and the history museum has old objects from many centuries.

Finally, walk along the river at sunset. The view is beautiful, and many local families come here to relax. There are often street performers too.

With a little planning, you can enjoy the city without spending much money. Just bring comfortable shoes and a bottle of water.
? c | When is there free music near the lake? | *On Sundays from four to six | Every evening | On Saturdays at noon | On Fridays at eight | The second paragraph says so. | On Sundays, there is free music near the lake from four to six in the afternoon.
? c | When is the old market busiest? | *Early in the morning | At lunchtime | In the evening | Late at night | The third paragraph says so. | Go early in the morning, when it is busiest.
? c | When are many museums free? | *On the first Sunday of every month | Every day of the week | Every Saturday morning | From four to six every Sunday | Many museums are free on the first Sunday of every month. | Many museums are free on the first Sunday of every month.
? c | When is the best time to walk along the river? | *At sunset | In the morning | At midday | Late at night | The text suggests walking along the river at sunset. | walk along the river at sunset.
? c | What does the text say about enjoying the city? | *You can enjoy it without spending much money. | You need a lot of money to enjoy it. | Every museum and park is expensive. | Only rich visitors can enjoy the city. | With a little planning, you can enjoy the city without spending much money. | you can enjoy the city without spending much money.

## News from the language school | ED
Dear students,

We have some important news about next term.

First, classes will start on Monday the fifth of September, not on the first as we said before. We are painting the classrooms, and the work will not be finished in time.

Second, we are opening two new courses. There will be a conversation class for adults on Tuesday and Thursday evenings, and an exam preparation class on Saturday mornings. Each class will have a maximum of twelve students, so please register early.

Third, our library now has more than five hundred new books, including easy readers for beginners. Students can borrow up to three books at a time for two weeks.

Finally, the price of our courses will stay the same this year. Students who register before the twentieth of August will get a ten percent discount.

If you have any questions, please contact the office by phone or email. The office is open from eight in the morning to six in the evening, Monday to Friday.

Best wishes,
The Sunrise Language School
? c | Why will classes start later? | *The classrooms are being painted | A teacher is ill | It is a holiday | The new books haven't arrived | The second paragraph explains. | We are painting the classrooms
? c | What is the maximum number of students in each new class? | *Twelve | Five | Twenty | Eight | Each new class will have no more than twelve students. | Each class will have a maximum of twelve students
? c | How many books can students borrow at a time? | *Up to three | Up to five | Only one | Up to ten | The fourth paragraph says so. | Students can borrow up to three books at a time
? c | What will happen to course prices this year? | *They will stay the same. | They will go up. | They will fall by half. | They will double next month. | The language school says course prices will stay the same this year. | the price of our courses will stay the same this year.
? c | What do students get if they register before the twentieth of August? | *A ten percent discount | A fifty percent discount | Three free courses | A free exam class | Students who register before the twentieth of August get a ten percent discount. | will get a ten percent discount.

## Losing my phone | TE
Last Friday, I lost my phone. I was on a crowded bus, and when I got off, I put my hand in my pocket. My phone wasn't there.

I felt sick. My whole life was on that phone: my photos, my contacts, my bank app and my notes for my exam the next week. I ran to the bus company office, but nobody had found it.

When I got home, I used my laptop to log into my account. I could see my phone on a map! It was still on the bus, which was now on the other side of the city. I called the bus company again and told them the bus number and the seat. Thirty minutes later, they called me back. The driver had found the phone under a seat.

The next morning, I picked it up from the bus station. I was so relieved. I bought the driver a coffee to say thank you.

After that day, I made some changes. I back up my photos every week, and I always keep my phone in my bag, not in my pocket.
? c | Where did the narrator lose the phone? | *On a crowded bus | In a café | At school | In a taxi | The first paragraph says so. | I was on a crowded bus
? c | How did the narrator find where the phone was? | *By seeing it on a map on the laptop | By calling it | By asking the police | By asking another passenger | The third paragraph explains. | I could see my phone on a map!
? c | Where did the driver find the phone? | *Under a seat | At the bus office | In a passenger's bag | Near the front door | The bus driver found the lost phone under a seat. | The driver had found the phone under a seat.
? c | What did the narrator do to thank the driver? | *Bought the driver a coffee | Gave the driver some money | Bought the driver a lunch | Sent the driver a thank-you card | The narrator bought the driver a coffee to say thank you. | I bought the driver a coffee to say thank you.
? c | How often does the narrator back up photos now? | *Every week | Every day | Every month | Once a year | Now the narrator backs up photos every week. | I back up my photos every week

## Saving for a trip to Japan | MS
For two years, my dream was to visit Japan. I wanted to see the cherry blossoms in spring and try real Japanese food. But the trip was expensive. I needed about two thousand dollars.

I made a plan. First, I opened a savings account and put in one hundred dollars every month from my salary. Second, I stopped buying coffee every morning. I made coffee at home instead, and I saved about thirty dollars a month.

I also started selling things I didn't need. I sold old clothes, books and a guitar I never played. That gave me two hundred dollars.

It wasn't always easy. Sometimes my friends went to expensive restaurants, and I stayed at home. But I kept looking at photos of Japan to stay motivated.

Finally, after eighteen months, I had enough money. Last April, I spent ten days in Japan. I saw the cherry blossoms in Kyoto, ate fresh sushi and stayed in a traditional house. It was even better than I imagined, and I was proud that I saved for it myself.
? c | How much money did the narrator need? | *About two thousand dollars | About two hundred dollars | About one hundred dollars | About thirty dollars | The narrator needed about two thousand dollars for the trip to Japan. | I needed about two thousand dollars.
? c | How did the narrator save on coffee? | *Made coffee at home | Drank tea instead | Stopped drinking coffee | Drank free coffee at work | The second paragraph explains. | I made coffee at home instead
? c | How much did selling old things give the narrator? | *Two hundred dollars | One hundred dollars | Thirty dollars | Five hundred dollars | The third paragraph says so. | That gave me two hundred dollars.
? c | What does the narrator say about saving money for the trip? | *It wasn't always easy. | It was always easy. | It took only six months. | It didn't need a plan. | Saving money for the trip wasn't always easy for the narrator. | It wasn't always easy.
? c | What did the narrator see in Kyoto? | *The cherry blossoms | Heavy winter snow | A music concert | A boat race | In Kyoto, the narrator saw the cherry blossoms. | I saw the cherry blossoms in Kyoto

## A wet weekend in Sa Pa | NW
Last October, my friends and I went to Sa Pa for a weekend of hiking. We booked a guide and planned to walk to some villages in the mountains.

Unfortunately, the weather was terrible. It rained heavily on Saturday morning, and the paths were very muddy. Our guide, a young woman called Mai, said it was too dangerous to walk the long route. We were disappointed, but we agreed.

Instead, Mai took us to her village by car. We visited her family's house, and her grandmother showed us how to make traditional cloth. It took her many hours to make a small piece, and the colours were beautiful. I bought a scarf to take home.

In the afternoon, the rain stopped for a while. We walked for an hour through rice terraces. The clouds moved across the mountains, and the view was amazing.

On Sunday, it rained again, so we spent the day in cafés in the town. The trip was not what we planned, but it was still wonderful. Sometimes bad weather gives you different experiences.
? c | What did the friends plan to do in Sa Pa? | *Hike to villages in the mountains | Go skiing | Visit museums | Stay in cafés all weekend | The first paragraph says so. | planned to walk to some villages in the mountains.
? c | Why didn't they walk the long route? | *It was too dangerous because of rain and mud | The guide was ill | They were too tired | They didn't have enough time | The second paragraph explains. | it was too dangerous to walk the long route.
? c | What did the narrator buy? | *A scarf | A coat | A dress | A hat | The narrator bought a scarf to take home from the village. | I bought a scarf to take home.
? c | What was the weather like on Sunday? | *It rained again. | It was sunny all day. | It was warm and dry. | It snowed heavily. | On Sunday, it rained again, so they spent the day in cafés. | On Sunday, it rained again
? c | How did the narrator feel about the trip in the end? | *It was still wonderful. | It was terrible and boring. | It was a complete failure. | It was worse than staying home. | Even with bad weather, the narrator felt the trip was still wonderful. | it was still wonderful.

## My favourite teacher | ED
The teacher I remember best is Mr. Quang. He taught us history when I was in grade nine. Before his class, I thought history was boring. It was just dates and names that I had to remember for tests.

Mr. Quang changed that. He didn't just read from the textbook. He told stories about real people from the past, how they lived, what they ate and what they were afraid of. Sometimes he brought old objects to class, like coins or letters, and let us hold them.

He also asked us to interview our grandparents about their lives. I talked to my grandfather for three hours about his childhood. I learned things about my family that I never knew.

Mr. Quang was strict about homework, but he was always fair. If we didn't understand something, he explained it again with a smile.

Thanks to him, I chose to study history at university. Last year, I became a history teacher myself. I try to teach my students the way Mr. Quang taught me.
? c | What did the narrator think of history before Mr. Quang's class? | *It was boring | It was exciting | It was very difficult | It was the best subject | The first paragraph says so. | I thought history was boring.
? c | What did Mr. Quang sometimes bring to class? | *Old objects like coins or letters | Films | Maps only | Board games | The second paragraph says so. | Sometimes he brought old objects to class, like coins or letters
? c | How long did the narrator talk to the grandfather? | *Three hours | Nine hours | Thirty minutes | One hour | The narrator talked to their grandfather for three hours about his childhood. | I talked to my grandfather for three hours
? c | What does the text say about Mr. Quang and homework? | *He was strict about homework. | He was not strict about homework. | He never checked homework. | He didn't give students homework. | Mr. Quang was strict about homework, though he was always fair. | Mr. Quang was strict about homework
? c | What is the narrator's job now? | *A history teacher | A school principal | A maths teacher | A university student | The narrator became a history teacher last year. | Last year, I became a history teacher myself.

## A street food tour | FD
When my friend Sarah visited Viet Nam, I took her on a street food tour in my city. I wanted to show her that the best food is often not in expensive restaurants.

We started at six in the evening at a small stall that sells grilled pork with rice noodles. Sarah loved it, but she said the chilli sauce was very hot! Next, we tried banh xeo, a crispy pancake with prawns and bean sprouts. You eat it with lettuce and dip it in fish sauce.

Then we walked to a famous dessert stall. We had che, a sweet dessert with beans, coconut milk and ice. Sarah said it was strange at first, but she finished the whole glass.

Our last stop was a coffee shop on the pavement. We sat on tiny plastic chairs and drank iced coffee with milk. Sarah laughed, because the chairs were so small.

The whole tour cost less than fifteen dollars for both of us. Sarah said it was her favourite evening in Viet Nam, and she took photos of every dish.
? c | What time did the tour start? | *Six in the evening | Six in the morning | Eight in the evening | Five in the afternoon | They started the street food tour at six in the evening. | We started at six in the evening
? c | What did Sarah say about the chilli sauce? | *It was very hot | It was sweet | It was too salty | It had no taste | The second paragraph says so. | she said the chilli sauce was very hot!
? c | What is che? | *A sweet dessert with beans, coconut milk and ice | A crispy pancake | A type of coffee | Grilled pork with rice noodles | The third paragraph explains. | a sweet dessert with beans, coconut milk and ice.
? c | How much did the whole tour cost for both of them? | *Less than fifteen dollars | More than fifty dollars | About forty dollars | Thirty dollars each | The whole food tour cost less than fifteen dollars for both of them. | The whole tour cost less than fifteen dollars for both of us.
? c | What did Sarah take photos of? | *Every dish | Only the iced coffee | Only the street stalls | Only the tiny chairs | Sarah took photos of every dish on the food tour. | she took photos of every dish.

## The city's new bikes | TP
Last year, our city started a bike-sharing scheme. There are now three hundred blue bicycles at forty stations around the city centre.

Using the bikes is easy. You download an app, register with your phone number and add some money. Then you scan the code on a bike, and it unlocks. When you finish, you leave the bike at any station.

The price is low. The first thirty minutes cost only fifty cents, and every extra thirty minutes costs another fifty cents. Students get a fifty percent discount.

Many people use the bikes to go to work or school. Tourists also like them, because they can visit different parts of the city easily. Some people say the bikes are better than taxis for short trips, because they don't get stuck in traffic.

However, there are some problems. Some stations are always empty in the morning, and others are full in the evening. The city is planning to add more stations next year. It also wants to build more bike lanes, because many riders say the roads are dangerous.
? c | How many bicycles are there? | *Three hundred | Four hundred | Two hundred | One hundred | There are three hundred blue bicycles in the bike-sharing scheme. | There are now three hundred blue bicycles
? c | How do you unlock a bike? | *Scan the code with the app | Use a key | Pay at a machine | Send a text message | The second paragraph explains. | you scan the code on a bike, and it unlocks.
? c | How much do the first thirty minutes cost? | *Fifty cents | One dollar | They are free | Two dollars | The third paragraph says so. | The first thirty minutes cost only fifty cents
? c | What does the text say about students using the bikes? | *They get a fifty percent discount. | They pay the full price. | They ride completely for free. | They pay more than tourists. | Students get a fifty percent discount on the bike-sharing price. | Students get a fifty percent discount.
? c | What do many riders say about the roads? | *The roads are dangerous. | The roads are very safe. | The roads have enough bike lanes. | The roads have no traffic. | Many riders say the roads are dangerous without more bike lanes. | many riders say the roads are dangerous.
"""

PASSAGES["A2"] += """
## Working at a hotel reception | WK
After I finished high school, I got a job at the reception desk of a hotel in Da Nang. The hotel has eighty rooms, and most of the guests are tourists from other countries.

My job is to welcome guests, check them in and out, and answer their questions. I work in shifts. One week I work from six in the morning to two in the afternoon, and the next week I work from two to ten in the evening.

The job is never boring. Guests ask me about everything: the best beaches, cheap restaurants, how to get to the airport and where to buy medicine. I have learned a lot about my own city because of their questions.

My English has improved a lot too. At first, I was nervous when I spoke to foreign guests. Now I feel much more confident. I am also learning some Korean, because many of our guests come from Korea.

The hardest part is when guests are angry. Last month, a man shouted at me because his room was not ready. I stayed calm, said sorry and gave him a free drink while he waited. Later, he came back and thanked me.
? c | How many rooms does the hotel have? | *Eighty | Sixty | Twenty | Forty | The hotel in Da Nang has eighty rooms. | The hotel has eighty rooms
? c | What are the narrator's working hours? | *Shifts that change every week | Nine to five every day | Only at night | Only on weekends | The second paragraph explains. | I work in shifts.
? c | Why is the narrator learning Korean? | *Many guests come from Korea | The manager asked | The narrator wants to move to Korea | A family member lives in Korea | The fourth paragraph explains. | because many of our guests come from Korea.
? c | How did the narrator react when an angry guest shouted? | *The narrator stayed calm. | The narrator got angry too. | The narrator shouted back. | The narrator called the police. | When the guest shouted, the narrator stayed calm and said sorry. | I stayed calm
? c | What did the angry guest do later? | *He came back and thanked the narrator. | He moved to another hotel. | He shouted at the manager. | He left without saying anything. | Later, the guest came back and thanked the narrator. | Later, he came back and thanked me.

## Learning to drive | TP
I started driving lessons three months ago, when I was eighteen. My father wanted to teach me, but after one lesson we argued, so I decided to go to a driving school.

My instructor is called Mr. Bao. He is very patient and never shouts, even when I make mistakes. In the first lessons, we practised in a large empty car park. I learned how to start the car, change gears and stop smoothly.

After a month, we started driving on real roads. It was very scary! There were motorbikes everywhere, and I had to watch all the mirrors at the same time. Once, I stopped the engine in the middle of a busy junction, and everyone behind me started using their horns.

The most difficult thing for me is parking. I have practised it many times, but I still need three or four tries to park between two cars.

My driving test is next month. There is a theory test on a computer and a practical test on the road. I am nervous, but Mr. Bao says I am ready. If I pass, my parents will let me drive their car at the weekend.
? c | Why did the narrator go to a driving school? | *The narrator and the father argued during a lesson | The father was too busy | It was cheaper | The father didn't have a car | The first paragraph explains. | after one lesson we argued, so I decided to go to a driving school.
? c | Where did the first lessons take place? | *In a large empty car park | On the motorway | In the city centre | On a quiet country road | The second paragraph says so. | we practised in a large empty car park.
? c | How does Mr. Bao behave during lessons? | *He is patient and never shouts. | He often shouts at the narrator. | He gets angry at every mistake. | He argues like the narrator's father. | Mr. Bao is very patient and never shouts when the narrator makes mistakes. | He is very patient and never shouts
? c | What is the most difficult thing for the narrator? | *Parking | Starting | Stopping | Changing gears | Parking between two cars is the most difficult thing for the narrator. | The most difficult thing for me is parking.
? c | How many parts does the driving test have? | *Two parts | One part | Three parts | Four parts | The driving test has two parts: a theory test and a practical test. | There is a theory test on a computer and a practical test on the road.

## My cousin's wedding | PF
Last Saturday, I went to my cousin Lan's wedding. It was the biggest party I have ever been to. More than three hundred guests came.

In the morning, there was a small traditional ceremony at the bride's house. Only close family members were there. The groom's family brought gifts on red trays: fruit, cakes, tea and betel leaves. Then the couple prayed in front of the family altar.

In the evening, there was a big party at a restaurant. The bride wore a beautiful white dress, and the groom wore a dark suit. There were ten courses of food, including seafood, roast chicken and a huge wedding cake.

During the party, the couple walked to every table to thank the guests. Many people gave money in red envelopes as a wedding present. There was also live music, and my uncle sang an old love song. He was not a good singer, but everybody clapped.

The party finished at ten o'clock. I was very tired, but I was happy to see my cousin so happy. Next year, it's my sister's turn to get married!
? c | How many guests came? | *More than three hundred | About two hundred | About one hundred | Fewer than fifty | More than three hundred guests came to Lan's wedding. | More than three hundred guests came.
? c | Who was at the morning ceremony? | *Only close family members | All the guests | Only the couple | Friends from school | The second paragraph says so. | Only close family members were there.
? c | How many courses of food were there? | *Ten | Five | Twenty | Three | The third paragraph says so. | There were ten courses of food
? c | How well did the narrator's uncle sing? | *He was not a good singer. | He sang very well. | He was a professional singer. | He had a wonderful voice. | The uncle was not a good singer, though everybody clapped. | He was not a good singer
? c | Who will get married next year? | *The narrator's sister | The narrator's cousin | The narrator's friend | The narrator's brother | The narrator writes that their sister will get married next year. | Next year, it's my sister's turn to get married!

## Floods in our street | NW
Every year in October, the rainy season brings heavy rain to our city. This year, the rain was the worst for many years.

On Tuesday afternoon, it started to rain very hard. It rained for six hours without stopping. By the evening, the water in our street was almost knee-high. Motorbikes stopped working in the water, and people had to push them home.

Our house is a little higher than the street, so the water didn't come inside. But our neighbours were not so lucky. The water entered their living room, and they had to move their furniture upstairs. My father and I went to help them. We carried their sofa, their television and some boxes up the stairs.

The next morning, the water went down. The street was full of mud and rubbish. Everyone on our street came out to clean it together. Some people brought brooms, and others brought buckets of clean water.

The city says it will build bigger drains next year. I hope it helps, because the floods are getting worse every year.
? c | When does the rainy season bring heavy rain? | *Every year in October | Every year in June | Only this year | Every year in March | The first paragraph says so. | Every year in October
? c | How long did it rain without stopping? | *Six hours | Two hours | Four hours | Twelve hours | It rained hard for six hours without stopping. | It rained for six hours without stopping.
? c | What happened to the narrator's house during the flood? | *The water didn't come inside. | The water entered the living room. | The water ruined the sofa and TV. | The family moved into a neighbour's house. | Because the narrator's house is higher than the street, the water didn't come inside. | so the water didn't come inside.
? c | What did the narrator and father carry upstairs? | *The neighbours' sofa, television and boxes | Their own furniture | Bags of rice | Buckets of clean water | The third paragraph says so. | We carried their sofa, their television and some boxes up the stairs.
? c | What does the city plan to build next year? | *Bigger drains | Higher streets | New bridges | Smaller houses | Next year, the city plans to build bigger drains to help stop flooding. | The city says it will build bigger drains next year.

## A charity run | HS
Last Sunday, I ran my first five-kilometre race. It was a charity run to raise money for a children's hospital. About two thousand people took part.

I started training two months before the race. At first, I could only run for ten minutes without stopping. I followed a plan from an app. I ran three times a week, a little longer each time. After six weeks, I could run five kilometres.

On the day of the race, I woke up at five o'clock. The race started at six thirty, before it got too hot. There were runners of all ages, from children to grandparents. Some people wore funny costumes. One man ran dressed as a banana!

I finished the race in thirty-four minutes. I wasn't fast, but I didn't stop once, and I was very proud of myself. At the finish line, volunteers gave us water and a medal.

The race raised more than fifty thousand dollars for the hospital. My friends and family gave me two hundred dollars. Now I'm planning to run ten kilometres next year.
? c | What was the race for? | *To raise money for a children's hospital | To choose a national team | To celebrate a festival | To build a new school | The first paragraph says so. | to raise money for a children's hospital.
? c | How often did the narrator train? | *Three times a week | Every day | Once a week | Twice a week | The second paragraph says so. | I ran three times a week
? c | How long did it take the narrator to finish? | *Thirty-four minutes | Ten minutes | Forty-five minutes | One hour | The narrator finished the five-kilometre race in thirty-four minutes. | I finished the race in thirty-four minutes.
? c | How many times did the narrator stop during the race? | *Not once | Twice | Three times | Several times | The narrator finished the race without stopping once. | I didn't stop once
? c | What distance does the narrator plan to run next year? | *Ten kilometres | Five kilometres | Two kilometres | Fifteen kilometres | The narrator is planning to run ten kilometres next year. | Now I'm planning to run ten kilometres next year.

## Choosing a university | ED
Next year, I will finish high school, and I need to choose a university. It is a big decision, and I am not sure what to do.

My parents want me to study medicine. My mother is a doctor, and she says it is a stable job that helps people. But I am not very good at biology, and I faint when I see blood!

I am more interested in graphic design. I love drawing, and I spend hours designing posters and logos on my computer. Last year, I won a design competition at my school. But my father worries that it is difficult to find a good job in design.

Last month, I visited two universities. At the design school, the students showed me their projects, and I was very excited. At the medical school, the buildings were modern, but I didn't feel the same excitement.

My teacher gave me good advice. She said, "Choose something you enjoy, because you will study it for four or five years." I am going to talk to my parents again this weekend and show them my design work.
? c | What do the narrator's parents want the narrator to study? | *Medicine | Design | Business | History | The second paragraph says so. | My parents want me to study medicine.
? c | Why is medicine difficult for the narrator? | *The narrator faints at the sight of blood | It is too expensive | The narrator doesn't like the school | The medical course lasts ten years | The second paragraph explains. | I faint when I see blood!
? c | What did the narrator win at school last year? | *A design competition | A biology prize | A maths competition | A science award | Last year, the narrator won a design competition at school. | Last year, I won a design competition at my school.
? c | How many universities did the narrator visit? | *Two | Three | Four | Five | Last month, the narrator visited two universities. | Last month, I visited two universities.
? c | What did the teacher advise choosing? | *Something you enjoy | The subject with the best salary | The subject your parents want | The shortest course at university | The teacher advised choosing something you enjoy because you study it for years. | Choose something you enjoy

## A cooking class in Hoi An | FD
When I visited Hoi An last spring, I took a cooking class. It was the best thing I did on my holiday.

The class started at eight in the morning at the local market. Our teacher, Mrs. Phuong, showed us how to choose fresh vegetables, herbs and fish. She told us that local people go to the market every day, because they like to cook with fresh food.

Then we took a small boat along the river to her cooking school. It was in a beautiful garden full of herbs. There were eight students in the class, from five different countries.

We cooked four dishes: spring rolls, a green papaya salad, fish in a clay pot and a soup. Mrs. Phuong explained every step, and she helped us when we made mistakes. My spring rolls were not very pretty, but they tasted good!

At the end, we sat together and ate everything we cooked. Mrs. Phuong gave us a small book with all the recipes. Since I came home, I have made the fish in a clay pot three times for my family.
? c | Where did the class start? | *At the local market | At the cooking school | On a boat | At a restaurant | The second paragraph says so. | The class started at eight in the morning at the local market.
? c | How did they get to the cooking school? | *By boat along the river | By bus | On foot | By bicycle | The third paragraph says so. | we took a small boat along the river to her cooking school.
? c | How many dishes did they cook? | *Four | Three | Five | Eight | The students cooked four dishes in the cooking class. | We cooked four dishes
? c | How did the narrator's spring rolls look? | *Not very pretty | Completely perfect | Better than the teacher's | Just like restaurant food | The narrator says the spring rolls tasted good, though they were not very pretty. | My spring rolls were not very pretty
? c | Which dish from the class has the narrator made three times for their family? | *Fish in a clay pot | Green papaya salad | Spring rolls | A bowl of soup | Since returning home, the narrator has made fish in a clay pot three times. | I have made the fish in a clay pot three times for my family.

## The second-hand shop | SH
There is a second-hand shop near my university. It sells used clothes, books, furniture and kitchen things. Everything in the shop was given by people who didn't need it any more.

I discovered the shop when I moved into my first flat. I needed a lot of things, but I didn't have much money. In the shop, I found a small table for five dollars, two chairs for eight dollars and a set of plates for three dollars. Everything was clean and in good condition.

The shop is run by volunteers. The money goes to a charity that helps old people who live alone. So when you buy something, you also help other people.

Now I go there almost every month. Last week, I bought a warm winter jacket for six dollars. In a normal shop, it would cost more than fifty. I also give things to the shop, like clothes that are too small for me.

Some of my friends think second-hand things are dirty or old-fashioned. I don't agree. Buying second-hand saves money, and it is good for the environment, because fewer things are thrown away.
? c | Where do the things in the shop come from? | *People who didn't need them any more | Factories | Other countries | Big supermarkets | The first paragraph says so. | Everything in the shop was given by people who didn't need it any more.
? c | How much did the small table cost? | *Five dollars | Three dollars | Eight dollars | Six dollars | The narrator found a small table for five dollars at the shop. | I found a small table for five dollars
? c | Who does the shop's money help? | *Old people who live alone | Students | Animals | Sick children | The third paragraph says so. | a charity that helps old people who live alone.
? c | How much did the winter jacket cost? | *Six dollars | More than fifty dollars | Eight dollars | Five dollars | The narrator bought the warm winter jacket for six dollars. | I bought a warm winter jacket for six dollars.
? c | What does the narrator think about buying second-hand? | *It is good for the environment. | It is dirty and old-fashioned. | It is more expensive than normal shops. | It makes people throw away more things. | The narrator thinks buying second-hand saves money and is good for the environment. | it is good for the environment

## A note for my new flatmate | HF
Hi Jenny,

Welcome to the flat! I'm sorry I'm not here today. I'm visiting my parents, and I'll be back on Sunday evening. Here are some things you need to know.

Your room is the one at the end of the hall, next to the bathroom. I cleaned it yesterday, and there are clean sheets on the bed. The window is a little difficult to open, so push it hard.

The kitchen is for both of us. Your shelf in the fridge is the bottom one. Please wash your dishes after you use them. I hate a full sink!

The rubbish goes out on Tuesday and Friday mornings. Please put plastic and paper in the blue bin and food in the green bin.

The Wi-Fi password is on a card next to the TV. If the internet stops working, turn the router off and on again. It usually works.

There is a good supermarket two minutes away, on the left after the traffic lights. I've left some milk and bread for you.

See you on Sunday!
Mai
? c | Why isn't Mai at the flat? | *Mai is visiting her parents | Mai is working | Mai is on holiday abroad | Mai is staying with a friend | The first paragraph explains. | I'm visiting my parents
? c | Where is Jenny's room? | *At the end of the hall, next to the bathroom | Next to the kitchen | Upstairs | Near the front door | The second paragraph says so. | Your room is the one at the end of the hall, next to the bathroom.
? c | Which shelf in the fridge is Jenny's? | *The bottom shelf | The top shelf | The middle shelf | The door shelf | Mai writes that Jenny's shelf in the fridge is the bottom one. | Your shelf in the fridge is the bottom one.
? c | Which bin does food go in? | *The green bin | The blue bin | The yellow bin | The red bin | Food goes in the green bin, while plastic and paper go in the blue bin. | food in the green bin.
? c | What has Mai left for Jenny? | *Some milk and bread | Some tea and rice | Some eggs and fruit | Some coffee and cake | Mai has left some milk and bread for Jenny. | I've left some milk and bread for you.

## Recycling in our building | EN
Our apartment building has two hundred flats. Until last year, all the rubbish went into one big room on the ground floor. It smelled terrible, and nothing was recycled.

Then a group of residents decided to change things. They had a meeting with the building manager and suggested a recycling system. The manager agreed, and now there are four different bins: one for paper, one for plastic, one for glass and metal, and one for food waste.

At first, many people didn't use the new bins correctly. They put plastic bags in the paper bin and food in the plastic bin. So the group made colourful posters with pictures and put them in the lifts. They also knocked on every door to explain the system.

Now, after one year, most people recycle. The amount of normal rubbish has gone down by almost half. The food waste is made into compost, and the building uses it in the small garden on the roof.

My mother is part of the recycling group. She says the biggest change is not the bins, but the way neighbours talk to each other now.
? c | How many flats are in the building? | *Two hundred | Twenty | Four hundred | One hundred | The apartment building has two hundred flats. | Our apartment building has two hundred flats.
? c | How many different bins are there now? | *Four | Two | Six | Three | The second paragraph says so. | now there are four different bins
? c | Where did the group put the posters? | *In the lifts | On the front door only | In every flat | In the roof garden | The third paragraph says so. | put them in the lifts.
? c | What has happened to the amount of normal rubbish? | *It has gone down by almost half. | It has doubled. | It has stayed the same. | It has grown a little. | Thanks to recycling, normal rubbish has gone down by almost half. | The amount of normal rubbish has gone down by almost half.
? c | Where is the compost from food waste used? | *In the small garden on the roof | In the rubbish room downstairs | In a park near the building | In pots inside the lifts | The building uses the compost in the small garden on the roof. | the building uses it in the small garden on the roof.

## A day without my phone | TE
Last Saturday, I tried an experiment. I didn't use my phone for a whole day. I wanted to see how much I really needed it.

In the morning, I felt strange. I usually check my messages before I get out of bed. Instead, I opened the window and listened to the birds. At breakfast, I talked to my parents instead of reading the news on my phone. My mother was surprised. "You're very chatty today," she said.

In the afternoon, I wanted to meet my friend Long. I couldn't send him a message, so I walked to his house. He was at home, and we played chess for two hours. We laughed a lot.

The hardest moment was in the evening. I wanted to know the result of a football match, and I felt very nervous about missing news. But I read a book and went to bed early.

The next day, I had forty messages. Most of them were not important at all. I learned that I don't need my phone as much as I think. Now I try to have one phone-free afternoon every week.
? c | What did the narrator do instead of checking messages in the morning? | *Opened the window and listened to the birds | Read the news | Went running | Went back to sleep | The second paragraph says so. | I opened the window and listened to the birds.
? c | Why did the narrator walk to Long's house? | *The narrator couldn't send a message | Long was ill | The bus was late | Long didn't have a phone | The third paragraph explains. | I couldn't send him a message, so I walked to his house.
? c | How long did they play chess? | *Two hours | One hour | Thirty minutes | Three hours | The narrator and Long played chess for two hours in the afternoon. | we played chess for two hours.
? c | What was true about most of the forty messages? | *They were not important at all. | They were very important. | They were all about schoolwork. | They needed an answer right away. | Most of the forty messages were not important at all. | Most of them were not important at all.
? c | How often does the narrator try to have a phone-free afternoon now? | *Every week | Every day | Once a month | Once a year | Now the narrator tries to have one phone-free afternoon every week. | Now I try to have one phone-free afternoon every week.

## The town festival | DL
Every year in September, my town has a festival to celebrate the end of the harvest. It lasts for three days, and people come from nearby villages to join the fun.

On the first day, there is a parade through the main street. Farmers decorate their carts with rice, fruit and flowers, and children in traditional clothes walk behind them playing drums.

On the second day, there are competitions. There is a cooking competition, a boat race on the river and a contest for the biggest pumpkin. Last year, my grandfather's pumpkin won second prize. It weighed more than forty kilos!

On the last evening, everybody meets in the town square. There is a big dinner with long tables, and families share food with each other. After dinner, there is music and dancing, and at ten o'clock there are fireworks over the river.

I love the festival because the whole town feels like one big family. Even people who moved to the city come back for it. This year, I am going to help my grandfather grow an even bigger pumpkin.
? c | How long does the festival last? | *Three days | Two days | Five days | One week | The town harvest festival lasts for three days every September. | It lasts for three days
? c | What happens on the first day? | *A parade through the main street | A boat race | Fireworks | A cooking competition | The second paragraph says so. | On the first day, there is a parade through the main street.
? c | What prize did the grandfather's pumpkin win? | *Second prize | First prize | No prize | Third prize | The third paragraph says so. | my grandfather's pumpkin won second prize.
? c | What time are the fireworks? | *At ten o'clock | At midnight | At eight o'clock | At six o'clock | On the last evening, there are fireworks over the river at ten o'clock. | at ten o'clock there are fireworks over the river.
? c | What do people who moved to the city do for the festival? | *They come back for it. | They never return for it. | They watch it on television. | They celebrate it in the city. | Even people who moved to the city come back for the town festival. | Even people who moved to the city come back for it.

## Visiting a friend in hospital | HE
Last week, my best friend Nam broke his leg playing football. He had an operation and had to stay in hospital for five days.

On Wednesday after school, I went to visit him with two classmates. We weren't sure what to bring. Flowers seemed strange for a boy, so we bought some fruit, a comic book and a card that everyone in our class signed.

The hospital was big and busy. A nurse at the front desk told us Nam was in room 302 on the third floor. When we arrived, he was watching TV and looked bored. His leg was in a white cast from his foot to his knee.

He was very happy to see us. We told him about everything that happened at school, and he laughed at our stories about the new maths teacher. We also wrote jokes and drew pictures on his cast.

After an hour, a nurse came in and said Nam needed to rest. Before we left, he asked us to bring his homework next time. That really surprised us! Nam says he will be back at school in two weeks, using crutches.
? c | How did Nam break his leg? | *Playing football | Falling off a bike | In a car accident | Playing basketball | The first paragraph says so. | broke his leg playing football.
? c | Why didn't they bring flowers? | *Flowers seemed strange for a boy | Flowers were too expensive | The hospital didn't allow them | The flower shop was closed | The second paragraph explains. | Flowers seemed strange for a boy
? c | Which floor was Nam's room on? | *The third floor | The first floor | The second floor | The fourth floor | A nurse told the visitors that Nam's room was on the third floor. | Nam was in room 302 on the third floor.
? c | What did the visitors write on Nam's cast? | *Short jokes | Maths homework | Phone numbers | Exam dates | The friends wrote jokes and drew pictures on Nam's cast. | We also wrote jokes and drew pictures on his cast.
? c | What did Nam ask his friends to bring next time? | *His homework | Some flowers | Another comic book | A football | Before they left, Nam asked his friends to bring his homework next time. | he asked us to bring his homework next time.

## My uncle's restaurant | WK
My uncle opened a small restaurant ten years ago. It serves noodle soup, and it is famous in our neighbourhood. Every morning, people wait in line to eat there.

My uncle's day starts at three in the morning. He makes the soup himself, and it takes six hours to cook the broth with beef bones, onions and spices. He says this is the secret: you can't make good soup quickly.

The restaurant opens at six and closes at two in the afternoon, when the soup is finished. There are four workers: my uncle, my aunt and two young cooks. My aunt takes the orders and the money, and she remembers what every regular customer likes.

During the summer holidays, I help at the restaurant. I wash bowls, clean tables and bring drinks to customers. It's hard work, and my uncle is strict. But he pays me well, and I eat a free bowl of soup every day!

My uncle works very hard, but he loves his job. He says the best moment is when a customer finishes the soup and says, "Delicious."
? c | How long ago did the uncle open the restaurant? | *Ten years ago | Six years ago | Three years ago | Two years ago | The uncle opened the small restaurant ten years ago. | My uncle opened a small restaurant ten years ago.
? c | How long does it take to cook the broth? | *Six hours | Two hours | All day | One hour | The second paragraph says so. | it takes six hours to cook the broth
? c | When does the restaurant close? | *At two in the afternoon | At midnight | At six in the evening | At ten at night | The third paragraph says so. | closes at two in the afternoon, when the soup is finished.
? c | When does the narrator work at the restaurant? | *During the summer holidays | All year round | Only on winter weekends | Every morning at three | The narrator helps at the restaurant during the summer holidays. | During the summer holidays, I help at the restaurant.
? c | What does the narrator get for free every day at the restaurant? | *A bowl of soup | A plate of beef | A cup of coffee | A bag of noodles | Every day at the restaurant, the narrator eats a free bowl of soup. | I eat a free bowl of soup every day!

## Lost in Bangkok | TR
On the second day of my holiday in Bangkok, I decided to explore the city alone. My hotel was near the river, and I wanted to visit a famous temple about two kilometres away.

I didn't take a map because I thought my phone was enough. But after one hour, my phone battery died. I was in a small street full of shops, and I didn't know where I was. Every street looked the same.

I tried to ask for directions, but many people didn't speak English, and I didn't speak Thai. Then I saw a small café. The owner was a young woman who spoke a little English. I showed her the name of my hotel on the hotel card in my wallet.

She drew a simple map on a napkin and pointed the way. She also let me charge my phone for twenty minutes while I drank an iced tea. It was the best iced tea I have ever had!

I found the temple that afternoon, and I got back to my hotel before dark. Now I always carry a small battery and the hotel card when I travel.
? c | Where did the narrator want to go? | *A famous temple | A shopping centre | The airport | A big museum | The first paragraph says so. | I wanted to visit a famous temple about two kilometres away.
? c | What happened to the phone? | *The battery died | It was stolen | It fell in the river | It was left at the hotel | The second paragraph says so. | my phone battery died.
? c | What did the café owner draw the map on? | *A napkin | A hotel card | A newspaper | A menu | The café owner drew a simple map on a napkin. | She drew a simple map on a napkin
? c | What happened when the narrator looked for the temple? | *The narrator found it that afternoon. | The narrator didn't find it. | The narrator reached it after dark. | The narrator waited until the next morning. | After charging the phone and getting a map, the narrator found the temple that afternoon. | I found the temple that afternoon
? c | What does the narrator always carry now when travelling? | *A small battery and the hotel card | A big map and a guidebook | Two phones and a laptop | A notebook and a napkin | Now the narrator always carries a small battery and the hotel card when travelling. | Now I always carry a small battery and the hotel card when I travel.

## The old cinema | PT
In the centre of our town, there is an old cinema called The Star. It opened in 1965, and for many years it was the most popular place in town.

When my parents were young, they went to The Star every Saturday night. Tickets were cheap, and the cinema had nine hundred seats. My father says it was always full, and people sometimes sat on the stairs.

But twenty years ago, a modern cinema opened in the new shopping centre. It had comfortable seats and the newest films. Fewer and fewer people went to The Star, and in 2010 it closed.

For many years, the building was empty. Then, last year, a group of young people bought it. They cleaned it, repaired the roof and painted the walls. Now it is open again, but it is different. It shows old films and films by young local directors. There is also a café and a small room for concerts.

My parents went there last month for the first time in thirty years. My mother said she felt young again. The building is old, but now it is full of life.
? c | When did The Star open? | *In 1965 | In 2010 | In 1995 | In 1985 | The old cinema called The Star opened in 1965. | It opened in 1965
? c | How many seats did the cinema have? | *Nine hundred | Three hundred | Two thousand | Five hundred | The second paragraph says so. | the cinema had nine hundred seats.
? c | Why did fewer people go to The Star? | *A modern cinema opened in the shopping centre | Tickets became expensive | The roof was broken | The cinema moved to another street | The third paragraph explains. | a modern cinema opened in the new shopping centre.
? c | What kind of films does the cinema show now? | *Old films and films by young local directors | Only the newest films, with no old ones | Only live concerts, with no films at all | Only children's cartoons on weekends | Now the cinema shows old films and films by young local directors. | It shows old films and films by young local directors.
? c | How did the narrator's mother feel at the cinema last month? | *She felt young again. | She felt tired and bored. | She missed the modern cinema. | She felt disappointed by the building. | Going back to The Star made the narrator's mother feel young again. | My mother said she felt young again.

## Adopting a cat | AN
For a long time, I wanted a pet, but my flat is small, and I work all day. A dog needs a lot of time and walks, so I decided to adopt a cat.

I didn't want to buy a cat from a shop. There are many cats without homes, so I went to an animal rescue centre. The centre had more than thirty cats, from small kittens to old cats.

I wanted a kitten at first, but a volunteer told me that kittens need a lot of attention and can damage furniture. She showed me an adult cat called Pepper. Pepper was four years old, black and very calm. She came to me and sat on my feet. I knew she was the right cat.

Before I could take Pepper home, the centre asked me many questions about my flat and my job. They also visited my flat to check it was safe. Adopting her cost thirty dollars, and that included her vaccinations.

Pepper has lived with me for six months now. She sleeps most of the day, and when I come home from work, she runs to the door. She has made my small flat feel like a real home.
? c | Why did the narrator choose a cat, not a dog? | *A dog needs a lot of time and walks | The narrator is afraid of dogs | Dogs are not allowed | The narrator doesn't like dogs | The first paragraph explains. | A dog needs a lot of time and walks
? c | How many cats did the centre have? | *More than thirty | About four | Fewer than ten | Exactly six | The animal rescue centre had more than thirty cats. | The centre had more than thirty cats
? c | Why did the volunteer not recommend a kitten? | *Kittens need a lot of attention and can damage furniture | Kittens are expensive | Kittens are often ill | The centre had no kittens | The third paragraph explains. | kittens need a lot of attention and can damage furniture.
? c | How much did adopting Pepper cost? | *Thirty dollars | Nothing, it was free | Four dollars | Sixty dollars | Adopting Pepper cost thirty dollars, which included her vaccinations. | Adopting her cost thirty dollars
? c | Why did people from the rescue centre visit the narrator's flat? | *To check it was safe | To drop off cat food | To clean the furniture | To meet the neighbours | The rescue centre visited the flat to check it was safe for Pepper. | They also visited my flat to check it was safe.

## A weekend job at the market | MS
Every Saturday and Sunday, I work at my aunt's fruit stall at the market. I started last year, when I was fifteen. I wanted to earn my own money.

The market opens at five in the morning, so I have to get up at half past four. It's hard, especially in winter, when it's still dark and cold. My aunt drives us to the market in her small truck full of fruit.

My job is to arrange the fruit, help customers and weigh the fruit on the scales. At first, I was slow with the money, and I made mistakes. Now I can calculate the change in my head very quickly. My maths teacher says my mental maths has improved a lot!

I earn twenty dollars each weekend. I save half of it in the bank, and I spend the other half on things I like, such as books and going out with friends.

The job has taught me a lot. I talk to many different people, and I've learned that customers come back when you are friendly and honest. My aunt says that when I finish school, I can help her with the business.
? c | Why did the narrator start working? | *To earn their own money | Because the aunt was ill | For a school project | To get better at maths | The first paragraph explains. | I wanted to earn my own money.
? c | What time does the narrator get up? | *Half past four | Five o'clock | Half past five | Six o'clock | The market opens at five, so the narrator gets up at half past four. | I have to get up at half past four.
? c | How was the narrator with money at first? | *The narrator was slow with the money. | The narrator was fast from the start. | The narrator never made any mistakes. | The narrator let customers count the change. | At first, the narrator was slow with the money and made mistakes. | At first, I was slow with the money
? c | How much does the narrator earn each weekend? | *Twenty dollars | Ten dollars | Fifty dollars | Thirty dollars | The fourth paragraph says so. | I earn twenty dollars each weekend.
? c | How much of the money does the narrator save? | *Half of it | All of it | A third of it | None of it | The narrator saves half of the weekend money in the bank. | I save half of it in the bank

## My English diary | ED
Six months ago, my English teacher gave our class some advice. She said, "Write a diary in English. Write just five sentences every day." Most of my classmates forgot about it after a week, but I continued.

At first, it was difficult. I didn't know many words, and my sentences were very simple: "Today I went to school. I ate rice. It was hot." I often used a dictionary, and it took me twenty minutes to write five sentences.

After a few weeks, it became easier. I started to write about my feelings and my plans, not only about what I did. I also started to use new words and phrases from my lessons. Sometimes I wrote a whole page!

Every Friday, I showed my diary to my teacher. She didn't correct every mistake. Instead, she underlined two or three mistakes and wrote a short comment. That helped me a lot.

Now my writing is much better, and I got the highest mark in my class in the last writing test. I also understand myself better, because writing helps me think. I'm going to keep my diary for as long as I can.
? c | How many sentences did the teacher suggest writing every day? | *Five | Twenty | Three | Two | The English teacher suggested writing five sentences every day. | Write just five sentences every day.
? c | What happened to most classmates? | *They forgot after a week | They wrote every day | They wrote in Vietnamese | They wrote only on Fridays | The first paragraph says so. | Most of my classmates forgot about it after a week
? c | How long did five sentences take at first? | *Twenty minutes | Five minutes | One hour | Thirty minutes | The second paragraph says so. | it took me twenty minutes to write five sentences.
? c | How did the teacher check the narrator's diary? | *She didn't correct every mistake. | She corrected every mistake. | She didn't read the diary at all. | She never wrote any comments. | The teacher did not correct every mistake in the narrator's diary. | She didn't correct every mistake.
? c | What mark did the narrator get in the last writing test? | *The highest mark in the class | The lowest mark in the class | An average mark | A failing mark | Keeping the diary helped the narrator get the highest mark in the class. | I got the highest mark in my class in the last writing test.

## Moving to a new flat | HF
Last month, my family moved to a new flat. Our old flat was very small, with only two rooms for five people. My brother and I slept in the living room.

The new flat is on the eighth floor of a modern building. It has three bedrooms, a kitchen, a living room and two bathrooms. Now I have my own room for the first time! It's small, but I can decorate it as I like. I painted one wall light green and put photos of my friends on it.

Moving was hard work. We packed everything into about sixty boxes. My father rented a van, and some friends helped us carry the furniture. The lift in the new building was broken on moving day, so we carried everything up eight floors. We were exhausted!

There are some things I miss about our old home. The old neighbourhood was full of small shops, and I knew everyone. Here, the neighbours are friendly, but I don't know them yet.

The best thing about the new flat is the view. From my window, I can see the river and the whole city at night.
? c | How many rooms did the old flat have? | *Two | Three | Five | Eight | The old flat had only two rooms for five people. | with only two rooms for five people.
? c | Which floor is the new flat on? | *The eighth floor | The second floor | The tenth floor | The fifth floor | The second paragraph says so. | The new flat is on the eighth floor
? c | Why did they carry everything up the stairs? | *The lift was broken | The van was too small | The flat was on the ground floor | The building had no lift | The third paragraph explains. | The lift in the new building was broken on moving day
? c | How well does the narrator know the new neighbours? | *The narrator doesn't know them yet. | The narrator knows all of them well. | The narrator has known them for years. | The narrator finds them unfriendly. | Although the new neighbours are friendly, the narrator doesn't know them yet. | I don't know them yet.
? c | What can the narrator see from the window? | *The river and the whole city | The old neighbourhood shops | Only a small garden | Only a broken lift | From the window, the narrator can see the river and the whole city at night. | I can see the river and the whole city at night.

## Too much sugar | HE
Many people eat much more sugar than they think. Sugar is not only in sweets and cakes. It is also in many other foods, like bread, sauces, yoghurt and breakfast cereals.

Drinks are one of the biggest problems. A can of cola contains about seven teaspoons of sugar. Many fruit juices and milk teas contain even more. Doctors say adults should eat less than six teaspoons of added sugar a day, and children even less.

Too much sugar is bad for our health. It can damage our teeth and make us gain weight. Over many years, it can also cause serious illnesses, like diabetes.

There are some easy ways to eat less sugar. First, drink water instead of sweet drinks. Second, read the labels on food packets. Sugar sometimes has different names, like glucose or syrup. Third, eat fresh fruit when you want something sweet. Fruit has natural sugar, but it also has fibre and vitamins.

You don't need to stop eating sweets completely. Just eat them less often, and enjoy them as a special treat.
? c | Which food can contain sugar, according to the text? | *Bread and sauces | Only sweets | Only cakes | Only chocolate | The first paragraph lists them. | It is also in many other foods, like bread, sauces, yoghurt and breakfast cereals.
? c | How many teaspoons of sugar are in a can of cola? | *About seven | Less than six | About two | About twenty | A can of cola has about seven teaspoons of sugar. | A can of cola contains about seven teaspoons of sugar.
? c | How much added sugar do doctors say adults should eat each day? | *Less than six teaspoons | About seven teaspoons | At least ten teaspoons | More than twelve teaspoons | Doctors say adults should eat less than six teaspoons of added sugar a day. | adults should eat less than six teaspoons of added sugar a day
? c | Which name for sugar does the text mention? | *Syrup | Salt | Starch | Fibre | The fourth paragraph says so. | like glucose or syrup.
? c | What does the text say about eating sweets? | *You don't need to stop completely. | You must stop eating sweets completely. | You should eat sweets at every meal. | You can eat as many sweets as you want. | The text says you do not need to stop eating sweets completely. | You don't need to stop eating sweets completely.

## A bus trip to the mountains | TP
Last month, I took a night bus from Ha Noi to Ha Giang, a province in the mountains in the far north of Viet Nam. The trip took about seven hours.

The bus was a sleeper bus. Instead of seats, there were small beds in two levels. I had a bed on the top level next to the window. Everyone had to take off their shoes and put them in a plastic bag.

The bus left at nine in the evening. At first, the road was flat and straight, and I fell asleep quickly. But after midnight, the road went up into the mountains. It had many sharp turns, and the bus moved from side to side. I woke up many times.

At half past four in the morning, the bus arrived in Ha Giang. It was still dark and quite cold. I had a hot bowl of noodle soup at a small stall near the bus station.

When the sun came up, I saw the mountains for the first time. They were tall and green, and there were clouds below me. The difficult trip was worth it.
? c | How long did the trip take? | *About seven hours | About four hours | About nine hours | About twelve hours | The night bus trip from Ha Noi to Ha Giang took about seven hours. | The trip took about seven hours.
? c | What did passengers have to do with their shoes? | *Put them in a plastic bag | Leave them at the station | Wear them all the time | Give them to the driver | The second paragraph explains. | put them in a plastic bag.
? c | Why did the narrator wake up many times? | *The mountain road had many sharp turns | It was too noisy | The bed was broken | It was too hot inside | The third paragraph explains. | It had many sharp turns, and the bus moved from side to side.
? c | When did the bus arrive in Ha Giang? | *At half past four in the morning | At twelve o'clock at noon | At nine o'clock in the evening | At twelve o'clock at midnight | The bus arrived in Ha Giang at half past four in the morning. | At half past four in the morning, the bus arrived in Ha Giang.
? c | What does the narrator think about the difficult trip? | *It was worth it. | It was not worth it. | It was a big mistake. | It was too boring. | After seeing the tall green mountains, the narrator felt the difficult trip was worth it. | The difficult trip was worth it.

## My brother's football dream | HS
My younger brother Khoa is fourteen, and he has one big dream: to play football for the national team. He has loved football since he was four years old.

Every day after school, he practises for two hours with his club. At the weekend, he plays matches. Even when it rains, he goes to practise. He says great players never miss training.

Last year, a coach from a famous football academy watched one of his matches. After the match, the coach talked to my parents. He invited Khoa to try out for the academy. Only twenty young players out of three hundred were chosen, and Khoa was one of them!

Now he lives at the academy during the week. He trains every day and studies normal school subjects too. The academy says that school is very important, because only a few players become professionals.

My parents miss him, but they are very proud. Every Sunday, we go to watch him play. I don't know if his dream will come true, but I admire how hard he works.
? c | How old is Khoa? | *Fourteen | Four | Twenty | Sixteen | Khoa is the narrator's fourteen-year-old younger brother. | My younger brother Khoa is fourteen
? c | How long does Khoa practise after school? | *Two hours | One hour | Four hours | Three hours | The second paragraph says so. | he practises for two hours with his club.
? c | How many young players were chosen for the academy? | *Twenty | Three hundred | Fifty | One hundred | The third paragraph says so. | Only twenty young players out of three hundred were chosen
? c | What do students at the academy do besides football training? | *They study normal school subjects. | They don't study school subjects. | They work part-time in shops. | They only watch matches on TV. | Students at the football academy also study normal school subjects. | studies normal school subjects too.
? c | How often does the family watch Khoa play? | *Every Sunday | Every day | Once a month | Once a year | Every Sunday, the family goes to watch Khoa play. | Every Sunday, we go to watch him play.

## A thank-you letter to my teacher | CO
Dear Mrs. Huong,

I am writing to say thank you before I leave school next month. You were my English teacher for three years, and you changed my life.

When I started in your class, I was very shy. I never answered questions, because I was afraid of making mistakes. You noticed this. You didn't force me to speak in front of the class. Instead, you asked me to help you with small things, like giving out papers. Slowly, I became more confident.

I remember the day you asked me to read my story to the class. My hands were shaking, but when I finished, everybody clapped. That was the first time I felt proud of myself at school.

You also gave me books to read in the holidays and always asked me what I thought about them. Because of you, I love reading in English.

Next year, I am going to study English at university. I want to become a teacher like you.

With many thanks,
Thao
? c | How many years was Mrs. Huong Thao's teacher? | *Three years | One year | Two years | Five years | Thao writes that Mrs. Huong was her English teacher for three years. | You were my English teacher for three years
? c | Why didn't Thao answer questions at first? | *Thao was afraid of making mistakes | Thao didn't understand English | Thao was often absent | Thao didn't like the teacher | The second paragraph explains. | because I was afraid of making mistakes.
? c | How did Mrs. Huong help Thao become confident? | *By asking for help with small things | By making Thao speak every day | By giving extra homework | By giving easier tests | The second paragraph explains. | you asked me to help you with small things, like giving out papers.
? c | How did the class react when Thao finished reading her story? | *Everybody clapped. | Everybody laughed. | Nobody listened. | Everybody left early. | When Thao finished reading her story, everybody in the class clapped. | everybody clapped.
? c | What does Thao want to become? | *A teacher | A writer | A nurse | A singer | Thao writes that she wants to become a teacher like Mrs. Huong. | I want to become a teacher like you.
"""

PASSAGES["B1"] = """
## Working from anywhere | WK
When Thanh started her small design company five years ago, all six employees worked in the same office. Then, during a long period when people had to stay at home, the company moved online. Something surprising happened: the work did not get worse. In fact, some projects were finished faster.

When the office reopened, Thanh asked her team what they wanted. Most of them preferred a mix: two days in the office and three days at home. One designer, Long, wanted to work from his hometown, three hundred kilometres away, so he could look after his elderly parents.

Thanh agreed, but she made some rules. Everyone had to be online between ten and three, and there was a video meeting every Monday morning. Once a month, the whole team met in person for a day of planning and a long lunch together.

The new system has advantages for the company too. Thanh moved to a smaller office and now pays forty percent less rent. She has also hired two new designers who live in other cities.

There are some difficulties. New employees sometimes feel lonely, and it is harder to share quick ideas. But Thanh says she will never go back to the old way. "People work better when they have some control over their lives," she says.
? c | What happened when the company moved online? | *The work did not get worse | Several employees left | The company lost clients | Most projects were delayed | The first paragraph explains. | the work did not get worse.
? c | Why did Long want to work from his hometown? | *To look after his elderly parents | Because rent there is cheaper | To start his own company | To study at a local college | The second paragraph explains. | so he could look after his elderly parents.
? c | Between what times must everyone be online? | *Between ten and three | Between six and nine | Between four and seven | Between five and eight | Thanh made a rule that everyone had to be online from ten until three. | Everyone had to be online between ten and three
? c | How has the company's rent changed? | *It pays forty percent less. | It pays forty percent more. | It pays the same rent as before. | It pays twice as much rent. | Moving to a smaller office reduced the company's rent by forty percent. | now pays forty percent less rent.
? c | What does Thanh say about returning to the old way of working? | *She will never go back to it. | She plans to return to it soon. | She wants everyone back five days a week. | She prefers the old office system. | Thanh says she will never return to the old way because people work better with some control. | Thanh says she will never go back to the old way.

## Why I sold my car | TP
For ten years, I drove to work every day. I thought I couldn't live without a car. Then, last year, my car broke down and the repair was going to cost almost a thousand dollars. I decided to try living without it for one month before I paid for the repair.

The first week was difficult. I had to learn the bus routes, and the bus to my office took forty-five minutes, fifteen minutes longer than driving. But I soon discovered that I could read on the bus. In one month, I finished three books, something I hadn't done for years.

For short trips, I bought a second-hand bicycle. I started cycling to the market and to visit friends. After a few weeks, I felt fitter, and I slept better at night.

I also calculated how much my car really cost me. With petrol, parking, insurance and repairs, it was about three hundred dollars a month. Now I spend about sixty dollars on transport.

At the end of the month, I didn't repair the car. I sold it. There are times when I miss it, especially when it rains or when I need to carry heavy things. For those times, I rent a car or take a taxi. Overall, my life is cheaper, healthier and less stressful.
? c | Why did the writer stop driving at first? | *The car broke down and the repair was expensive | The writer moved closer to work | The writer lost their licence | The writer wanted to save travel time | The first paragraph explains. | my car broke down and the repair was going to cost almost a thousand dollars.
? c | How many books did the writer finish in the first month? | *Three books | One book | Six books | Ten books | The writer started reading on the bus and finished three books in one month. | In one month, I finished three books
? c | How much did the car cost the writer each month? | *About three hundred dollars | About sixty dollars | About a thousand dollars | About five hundred dollars | The fourth paragraph says so. | it was about three hundred dollars a month.
? c | How often does the writer miss the car? | *Sometimes | Never | Every day | All the time | The writer admits there are times when they miss having the car. | There are times when I miss it
? c | What does the writer do when a car is needed, such as in the rain? | *Rent a car or take a taxi | Drive the old repaired car | Ride the second-hand bicycle | Take the forty-five-minute bus | For times when it rains or they carry heavy things, the writer rents a car or takes a taxi. | For those times, I rent a car or take a taxi.

## The Thursday English club | ED
Every Thursday evening, about twenty people meet in a room above a café in the city centre. They are students, office workers, a retired doctor and even a taxi driver. They have one thing in common: they all want to speak better English.

The English club was started two years ago by Minh, a university student. He noticed that many people studied English for years but were still afraid to speak. "In class, we learn grammar and take tests," he says. "But we rarely practise real conversation."

The club is free, and there is no teacher. Each week, one member chooses a topic, such as travel, food or technology. Members sit in small groups of four or five and talk for an hour. Then each group shares the most interesting ideas with everyone. Sometimes foreign visitors join the club, and everyone enjoys the chance to talk with them.

The most important rule is that nobody laughs at mistakes. Minh believes that people learn faster when they feel relaxed.

Hoa, a nurse, has come every week for a year. "When I started, I could only say a few sentences," she says. "Last month, I helped a foreign patient at the hospital in English. I was so proud."
? c | What do all the club members have in common? | *They want to speak better English | They are all students | They all work in the city centre | They are all English teachers | The first paragraph explains. | they all want to speak better English.
? c | Why did Minh start the club? | *People rarely practise real conversation in class | He wanted to earn money | His teacher asked him | He wanted to teach grammar | The second paragraph explains. | we rarely practise real conversation.
? c | How much does it cost to attend the Thursday English club? | *Nothing, because it is free | A small fee each week | A monthly membership fee | A fee to pay the teacher | The passage clearly states that the Thursday English club is free. | The club is free
? c | What is the most important rule? | *Nobody laughs at mistakes | Everyone speaks for one hour | Members must take grammar tests | Only teachers choose the topic | Minh believes people learn faster when relaxed, so nobody laughs at mistakes. | The most important rule is that nobody laughs at mistakes.
? c | Who did Hoa help in English at the hospital? | *A foreign patient | A retired doctor | A taxi driver | A university student | Hoa says she used English last month to help a foreign patient at the hospital. | I helped a foreign patient at the hospital in English.

## The town without plastic bags | EN
Three years ago, a small coastal town decided to stop using plastic bags. Shops were no longer allowed to give them to customers, and people had to bring their own bags or buy a cloth bag.

The idea came from a group of high school students. They organised a beach clean-up and collected more than two hundred kilos of rubbish in one morning. Most of it was plastic bags. The students took photos and showed them at a town meeting. Many people were shocked.

At first, some shop owners were worried. They thought customers would be angry and go to shop in other towns. A few customers did complain, especially older people who were used to plastic bags. But most people changed their habits quickly. Several local women started a business making colourful bags from old clothes, and tourists love buying them as souvenirs.

Today, the beach is much cleaner, and fishermen say they find less plastic in their nets. Other towns in the region are now thinking about doing the same thing.

The students who started the campaign are now at university. One of them, Lan, is studying environmental science. "We showed that young people can change things," she says.
? c | Where did the idea come from? | *A group of high school students | The town mayor | Local fishermen | Local shop owners | The second paragraph explains. | The idea came from a group of high school students.
? c | How much rubbish did the students collect in one morning? | *More than two hundred kilos | About twenty kilos | Around fifty kilos | One hundred kilos | During their beach clean-up, the students collected over two hundred kilos of rubbish in one morning. | collected more than two hundred kilos of rubbish in one morning.
? c | What were shop owners worried about at first? | *Customers would shop in other towns | Bags would be too expensive | Tourists would stop coming | Their shops would have to close | The third paragraph explains. | They thought customers would be angry and go to shop in other towns.
? c | How did customers react to the new rule at first? | *A few customers complained about it. | All customers were happy from the start. | Every customer shopped in other towns. | Only young customers complained about it. | While most people adapted quickly, a few customers, especially older ones, complained at first. | A few customers did complain
? c | What do fishermen say about their nets now? | *They find less plastic in them. | They find more plastic than before. | They catch more rubbish than fish. | They cannot use their nets now. | Because the town stopped using plastic bags, fishermen now find less plastic in their nets. | fishermen say they find less plastic in their nets.

## Learning a language at fifty | ED
Many people believe that adults cannot learn a new language well. Mrs. Lan, a fifty-two-year-old accountant, disagrees. Two years ago, she started learning Japanese, and today she can have a simple conversation and read short stories.

She decided to learn because her son moved to Japan for work and married a Japanese woman. "I wanted to talk to my daughter-in-law and, one day, to my grandchildren," she explains.

At first, it was very hard. She found the writing system especially difficult. She also worried that she was too old and that her memory was not good enough. But she discovered some advantages too. As an adult, she was more organised and more motivated than when she was a student.

Her method is simple. She studies for thirty minutes every morning before work. She uses an app for vocabulary, listens to Japanese podcasts while she cooks and has an online lesson with a teacher in Osaka every Saturday.

Last spring, she visited her son in Japan for three weeks. She ordered food in restaurants, asked for directions and talked with her daughter-in-law's parents. "They were very surprised," she laughs. "Now they are learning Vietnamese!"
? c | Why did Mrs. Lan start learning Japanese? | *To talk with her son's Japanese family | For her job | To travel around Japan | To live in Japan permanently | The second paragraph explains. | I wanted to talk to my daughter-in-law
? c | What did she find especially difficult? | *The writing system | Pronunciation | Listening | Grammar | The third paragraph says so. | She found the writing system especially difficult.
? c | How long does she study every morning? | *Thirty minutes | Ten minutes | One hour | Two hours | Mrs. Lan studies Japanese for thirty minutes every morning before work. | She studies for thirty minutes every morning before work.
? c | Which city is Mrs. Lan's online teacher in? | *Osaka | Tokyo | Ha Noi | Kyoto | Every Saturday, Mrs. Lan has an online lesson with a teacher in Osaka. | has an online lesson with a teacher in Osaka every Saturday.
? c | Which language are her daughter-in-law's parents now learning? | *Vietnamese | Japanese | English | French | After Mrs. Lan talked with them in Japanese, her daughter-in-law's parents began learning Vietnamese. | Now they are learning Vietnamese!

## Three generations of bakers | WK
The Hong Phat bakery has been in the same street for over sixty years. It was opened by Mr. Phat in 1962, and today it is run by his granddaughter, Vy.

When Mr. Phat started, he baked only one kind of bread, the long crispy loaf that is popular all over Viet Nam. He got up at two o'clock every morning to bake, and he sold the bread from a wooden cart.

His son, Vy's father, expanded the business. In the 1990s, he opened a real shop and started making cakes for weddings and birthdays. The bakery became famous in the neighbourhood for its coconut cake.

When Vy took over five years ago, the bakery was having problems. Big chain bakeries had opened nearby, and young customers were buying from them instead. Vy, who studied business, made some changes. She started selling online, created a website with photos of the cakes and added healthier options, like wholemeal bread.

But she did not change everything. The bread is still made with her grandfather's recipe, and older customers still come every morning. "Our customers trust us because some things stay the same," Vy says. Her grandfather, now ninety, still visits the shop on Sundays to check the bread.
? c | When was the bakery opened? | *In 1962 | In 1952 | In 1990 | Five years ago | Mr. Phat first opened the Hong Phat bakery in 1962. | It was opened by Mr. Phat in 1962
? c | How did Mr. Phat sell his bread? | *From a wooden cart | In a big shop | Online | At a street market | The second paragraph says so. | he sold the bread from a wooden cart.
? c | What was the bakery famous for in the 1990s? | *Its coconut cake | Its wholemeal bread | Its wedding flowers | Its chocolate cakes | The third paragraph says so. | The bakery became famous in the neighbourhood for its coconut cake.
? c | Whose recipe is still used to make the bread today? | *Her grandfather's recipe | A big chain bakery's recipe | Her father's new recipe | Her own modern recipe | Although Vy made business updates, the bread is still made using her grandfather's recipe. | The bread is still made with her grandfather's recipe
? c | What subject did Vy study before taking over the bakery? | *Business | Baking | Cooking | History | The fourth paragraph states that Vy studied business before changing how the bakery ran. | Vy, who studied business, made some changes.

## The night market economy | SH
Every evening at six o'clock, an empty car park in the city centre changes completely. Dozens of stalls appear, lights are turned on, and the smell of grilled food fills the air. By eight o'clock, thousands of people are walking between the stalls.

For many families, the night market is an important source of income. Mrs. Hien has sold grilled corn there for twelve years. During the day, she works as a cleaner. The money from the market helps her pay for her children's school fees. "It's tiring to work day and night," she says, "but this is how we built our life."

The market is also good for young people starting a business. Renting a stall costs much less than renting a shop. Duy, a twenty-three-year-old graphic designer, sells T-shirts with his own designs. If his designs sell well at the market, he plans to open an online shop.

However, the market also creates problems. Residents nearby complain about noise and rubbish, and traffic is terrible on weekend nights. Last year, the city introduced new rules: the market must close at eleven, and every stall must take its rubbish away.

Most people agree that the market is worth keeping. It brings life to the city and gives many people a chance to earn a living.
? c | What is the place used for during the day? | *A car park | A school | A football field | A bus station | The first paragraph says so. | an empty car park in the city centre changes completely.
? c | How long has Mrs. Hien sold grilled corn at the market? | *Twelve years | Two years | Six years | Twenty-three years | Mrs. Hien has sold grilled corn at the night market for twelve years. | Mrs. Hien has sold grilled corn there for twelve years.
? c | Why is the market good for young people starting a business? | *A stall costs much less than a shop | They get free training | The city gives them money | They pay no rent at all | The third paragraph explains. | Renting a stall costs much less than renting a shop.
? c | What are Duy's plans for an online shop? | *He plans to open one if his T-shirts sell well. | He already runs one with his friends. | He closed his online shop last year. | He has no plans to sell online. | Duy does not have an online shop yet, but he plans to open one if his designs sell well. | he plans to open an online shop.
? c | What is one of the new rules for stalls at the night market? | *Every stall must take its rubbish away. | Stalls must stay open until midnight. | Stalls can only open on weekends. | Stalls can no longer sell grilled food. | Under the city's new rules, the market closes at eleven and every stall must remove its rubbish. | every stall must take its rubbish away.

## Sleep and learning | HE
Many students believe that studying late into the night is the best way to prepare for an exam. But scientists say this is often a mistake. Sleep plays an important role in learning and memory.

While we sleep, the brain is not resting completely. It organises the information we learned during the day and moves important memories to long-term storage. Studies show that students who sleep well after studying remember more than students who stay awake.

Lack of sleep also affects concentration. A tired brain finds it harder to focus and solve problems. People who sleep less than six hours a night often make more mistakes and feel more stressed.

Teenagers need eight to ten hours of sleep a night, but many get much less. One reason is screens. The light from phones and computers makes the brain think it is still daytime, so it becomes harder to fall asleep.

Experts give some simple advice. Try to go to bed and wake up at the same time every day, even at weekends. Stop using screens an hour before bed. And if you have an exam, study in the afternoon or early evening, then get a good night's sleep. Your brain will do the rest.
? c | According to scientists, what is often a mistake? | *Studying late into the night before an exam | Studying in the afternoon | Sleeping more than eight hours | Turning off screens before bed | The first paragraph explains. | studying late into the night is the best way to prepare for an exam. But scientists say this is often a mistake.
? c | What does the brain do during sleep? | *Organises information and stores important memories | Forgets everything | Rests completely | Slows down memory storage | The second paragraph explains. | It organises the information we learned during the day
? c | How many hours of sleep do teenagers need? | *Eight to ten hours | Less than six hours | Four to five hours | Twelve to fourteen hours | The fourth paragraph says teenagers need eight to ten hours of sleep each night. | Teenagers need eight to ten hours of sleep a night
? c | How does light from phones and computers affect the brain at night? | *It makes the brain think it is still daytime. | It helps the brain fall asleep faster. | It helps the brain remember more facts. | It improves concentration the next morning. | Screen light makes the brain think it is still daytime, so falling asleep becomes harder. | makes the brain think it is still daytime
? c | When do experts advise going to bed and waking up at the same time? | *Every day, even at weekends | Only on school days | Only on nights before an exam | Only during the school term | Experts advise keeping the same sleep and wake times every day, including at weekends. | even at weekends.

## A year in New Zealand | TR
After I finished university, I didn't start working immediately. Instead, I went to New Zealand on a working holiday visa. It allowed me to stay for one year and work to pay for my travels.

For the first three months, I worked on a fruit farm picking apples. The work was physically hard, and I had to start at six in the morning. But I worked with people from all over the world: Germany, Chile, Japan and France. We lived together in a big wooden house, and in the evenings we cooked dishes from our countries.

With the money I saved, I travelled around the country for two months. I hiked in national parks, saw glaciers and swam with dolphins. The landscape was more beautiful than anything I had seen before.

Then I got a job in a café in Wellington. My English improved enormously, because I talked to customers all day. I also learned to make very good coffee!

The year changed me. Before, I was shy and depended on my parents for everything. In New Zealand, I had to solve problems alone, like finding a place to live and opening a bank account. When I came home, I felt more confident, and I found a job in tourism quickly.
? c | What did the visa allow the writer to do? | *Stay for one year and work | Study at a university | Stay for five years | Live there permanently | The first paragraph explains. | It allowed me to stay for one year and work to pay for my travels.
? c | What fruit did the writer pick? | *Apples | Oranges | Bananas | Grapes | During the first three months in New Zealand, the writer picked apples on a fruit farm. | I worked on a fruit farm picking apples.
? c | Where did the writer work after travelling? | *In a café in Wellington | On a dolphin boat | In a hotel | In a national park | The fourth paragraph says so. | Then I got a job in a café in Wellington.
? c | What was the writer like before going to New Zealand? | *Shy and dependent on parents | Very confident and independent | Comfortable talking to strangers | Experienced at solving problems alone | Before the trip, the writer was shy and depended on their parents for everything. | Before, I was shy and depended on my parents for everything.
? c | What kind of job did the writer find quickly after returning home? | *A job in tourism | A job on a fruit farm | A job in a coffee shop | A job at a local bank | After coming home more confident, the writer quickly found a job in tourism. | I found a job in tourism quickly.

## The real cost of cheap clothes | SH
Clothes have never been cheaper. Today, you can buy a T-shirt for the price of a cup of coffee. Many people buy new clothes every month and throw away clothes after wearing them only a few times. This is often called fast fashion.

But cheap clothes have hidden costs. Making clothes uses huge amounts of water. Producing one cotton T-shirt can use more than two thousand litres. Factories also use chemicals to colour fabrics, and in some countries these chemicals end up in rivers.

There are also human costs. Many clothes are made in factories where workers earn very low wages and work long hours. Some factories are not safe.

What can we do? Experts suggest a few simple steps. First, buy fewer clothes, but choose better quality ones that last longer. Second, take care of your clothes: wash them at lower temperatures and repair them when they are damaged. Third, try buying second-hand clothes or swapping clothes with friends.

Some young people are leading the change. In many cities, there are now clothes-swapping events where people bring clothes they don't wear and take something new home. It's free, it's fun, and it's better for the planet.
? c | What is fast fashion? | *Buying many cheap clothes and throwing them away quickly | Making clothes very quickly by hand | Clothes for sport | Buying expensive clothes that last | The first paragraph explains. | Many people buy new clothes every month and throw away clothes after wearing them only a few times.
? c | How much water can one cotton T-shirt use? | *More than two thousand litres | About two hundred litres | Around five hundred litres | Less than one thousand litres | Producing a single cotton T-shirt can use over two thousand litres of water. | Producing one cotton T-shirt can use more than two thousand litres.
? c | What does the text say about safety in clothes factories? | *Some factories are not safe. | All clothes factories are unsafe. | Every clothes factory is safe. | Cheap clothes come only from safe factories. | The third paragraph explains that some, though not all, clothes factories are unsafe. | Some factories are not safe.
? c | What do experts suggest? | *Buying fewer, better-quality clothes | Buying only new clothes | Washing clothes at high temperatures | Throwing away damaged clothes | The fourth paragraph says so. | buy fewer clothes, but choose better quality ones that last longer.
? c | What does the text say about the cost of clothes-swapping events? | *They do not cost any money. | They cost as much as a coffee. | They cost a small weekly fee. | They require buying new items. | The last paragraph states that clothes-swapping events are free, fun, and better for the planet. | It's free, it's fun, and it's better for the planet.

## A street that shares | PT
On Hoa Binh Street, nobody needs to buy a ladder. If you need one, you just borrow it from Mr. Tuan at number fourteen. Need a drill? Ask Mrs. Mai. A big pot for a family party? Number twenty-two has one.

It all started two years ago, when a resident named Linh created an online group for the street. At first, people used it to share news, like water cuts or lost cats. Then Linh had an idea. She asked everyone to make a list of things they owned but rarely used. Soon, the group had a list of more than a hundred items, from tents to sewing machines.

The system is simple. If you want to borrow something, you post a message in the group, and the owner replies. Things are always returned within a week. Nobody pays money, but people often give a small gift, like fruit or homemade cakes.

The project has saved residents money, but Linh says the biggest benefit is something else. "Before, we didn't know our neighbours. Now we stop and talk in the street," she says.

Recently, a local newspaper wrote about Hoa Binh Street, and three other streets in the city have started their own sharing groups.
? c | What can you borrow from Mr. Tuan? | *A ladder | A drill | A big pot | A sewing machine | The first paragraph says so. | you just borrow it from Mr. Tuan at number fourteen.
? c | What did people first use the online group for? | *Sharing news like water cuts or lost cats | Selling things | Organising parties | Buying new tools together | The second paragraph explains. | people used it to share news, like water cuts or lost cats.
? c | Within how long must things be returned? | *Within a week | Within one hour | Within a month | Within two years | In this sharing system, borrowed items are always returned within a week. | Things are always returned within a week.
? c | How much money do borrowers pay when they use someone's things? | *No money at all | A small fee | Half the shop price | A monthly payment | Nobody pays money to borrow items, though people often give a small gift like fruit or cake. | Nobody pays money
? c | How many other streets in the city have started their own sharing groups? | *Three other streets | No other streets | Fourteen other streets | Twenty-two other streets | Following a local newspaper story, three other streets in the city started sharing groups. | three other streets in the city have started their own sharing groups.

## Should children have smartphones? | TE
At what age should children get their first smartphone? This question causes many arguments in families. Some parents give phones to children at eight or nine; others wait until fourteen or later.

Parents who give phones early often say it is about safety. With a phone, children can call their parents at any time, and parents can see where their children are. Some also say that children need to learn to use technology, because it will be important in their future.

However, many experts are worried. They say young children who spend a lot of time on phones may sleep less, play outside less and have more problems concentrating at school. Social media can also make children feel bad about themselves when they compare their lives with others.

Some families have found a middle way. They give young children a simple phone that can only make calls and send messages. When children are older, they get a smartphone, but with rules, such as no phones at the dinner table or in the bedroom at night.

Most experts agree that the age is less important than how the phone is used. Talking openly with children about the risks is the most important step.
? c | Why do some parents give phones early? | *For safety | To save money | Because schools require it | To help them sleep better | The second paragraph explains. | Parents who give phones early often say it is about safety.
? c | Which worry do experts mention? | *Children may sleep less and concentrate less | Phones are too expensive | Children will lose their phones | Phones will break too easily | The third paragraph explains. | young children who spend a lot of time on phones may sleep less
? c | What kind of phone do some families give to young children instead of a smartphone? | *A simple phone for calls and messages | A smartphone for social media | A phone used at the dinner table | A smartphone for the bedroom at night | As a middle way, some families give young children a simple phone that only makes calls and sends messages. | They give young children a simple phone that can only make calls and send messages.
? c | What is one rule some families use? | *No phones at the dinner table | No phone calls to parents | Phones only during school lessons | Smartphones for eight-year-olds | When older children get smartphones, some families set rules like keeping phones off the dinner table. | no phones at the dinner table or in the bedroom at night.
? c | What do most experts say about the age a child gets a phone? | *It is less important than how the phone is used. | It is more important than how the phone is used. | Children must always wait until they are eighteen. | Every eight-year-old needs their own smartphone. | Most experts agree that how a phone is used matters more than the child's age. | the age is less important than how the phone is used.

## Life on the night shift | HE
When most people go to sleep, Hanh goes to work. She is a nurse in the emergency department of a big hospital, and she works nights, from eight in the evening to eight in the morning, four nights a week.

Night shifts are often busy. There are car accidents, people with sudden pains and older patients who fall at home. With fewer doctors in the hospital at night, nurses have to make quick decisions. "You need to stay calm and think clearly, even at four in the morning," Hanh says.

The hardest part is the effect on her body. Sleeping during the day is difficult, because of noise and light. She uses thick curtains and earplugs, but she still sleeps only five or six hours. She also finds it hard to eat at normal times.

Her social life has changed too. She often misses family dinners and parties with friends. Her husband works during the day, so sometimes they only see each other for an hour.

So why does she do it? Night shifts pay more, and she likes the strong teamwork. "At night, we really depend on each other," she says. "And when a patient goes home well, I know my work matters."
? c | How many nights a week does Hanh work? | *Four nights | Two nights | Six nights | Seven nights | Hanh works night shifts in the emergency department four nights a week. | four nights a week.
? c | Why must nurses make quick decisions at night? | *There are fewer doctors | There are fewer patients | The hospital is closed | They work completely alone | The second paragraph explains. | With fewer doctors in the hospital at night, nurses have to make quick decisions.
? c | What does Hanh use to sleep in the day? | *Thick curtains and earplugs | Sleeping pills | A special bed | An eye mask | The third paragraph says so. | She uses thick curtains and earplugs
? c | How many hours does Hanh usually sleep during the day? | *Five or six hours | Eight hours | Ten hours | Twelve hours | Even with thick curtains and earplugs, Hanh only sleeps for five or six hours during the day. | she still sleeps only five or six hours.
? c | What is one reason Hanh chooses to work night shifts? | *Night shifts pay more. | She sleeps better during the day. | She sees her husband more often. | The hospital is quiet at night. | Hanh works night shifts because they pay more and she likes the strong teamwork. | Night shifts pay more

## On a cooking show | FD
Last year, Phong, a twenty-six-year-old office worker, did something he never expected: he took part in a national TV cooking competition.

Phong had always loved cooking, but he had never studied it. He learned from his grandmother and from online videos. His friends told him to apply for the show, and he sent a video of himself cooking his grandmother's fish soup. A week later, the producers called.

The competition was much harder than it looked on TV. Each episode, the contestants had to cook a dish in sixty minutes, and sometimes they didn't know the ingredients until the clock started. There were cameras everywhere, and the judges were strict. In the third episode, Phong burned his sauce and almost went home.

But he learned quickly. He discovered that the judges valued simple, well-cooked food more than complicated dishes. In the final, he cooked a modern version of his grandmother's fish soup. He didn't win, but he came second out of twenty contestants.

The show changed his life. After it was broadcast, a restaurant owner offered him a job as a junior chef. Phong left his office job, and now he is working towards his dream of opening his own restaurant.
? c | How did Phong learn to cook? | *From his grandmother and online videos | At a cooking school | At a restaurant | From old cookbooks | The second paragraph explains. | He learned from his grandmother and from online videos.
? c | How long did contestants have to cook each dish? | *Sixty minutes | Twenty minutes | Thirty minutes | Three hours | In each episode, contestants had sixty minutes to cook a dish. | the contestants had to cook a dish in sixty minutes
? c | What did the judges value? | *Simple, well-cooked food | Complicated dishes | Expensive ingredients | Unusual spices | The fourth paragraph explains. | the judges valued simple, well-cooked food more than complicated dishes.
? c | What place did Phong finish in the cooking competition? | *Second place | First place | Third place | Last place | Phong did not win first place, but he finished second out of twenty contestants. | He didn't win, but he came second out of twenty contestants.
? c | What job does Phong do now? | *A junior chef | An office worker | A TV producer | A restaurant owner | After the show, a restaurant owner hired Phong as a junior chef. | a restaurant owner offered him a job as a junior chef.

## Bringing an old house back to life | HF
When Duc and Thu bought an old house in Hoi An, their friends thought they were crazy. The house was more than a hundred years old. The roof leaked, the wooden walls were damaged by insects, and there was no modern kitchen.

The couple wanted to keep the character of the old house while making it comfortable to live in. They found a local carpenter, Mr. Sang, who had repaired many traditional houses. He told them that the main wooden structure was still strong. Only some parts needed to be replaced.

The work took eighteen months, much longer than they expected. Finding the right wood was difficult, and the rainy season stopped the work for several weeks. The cost was also higher than planned. They spent almost all their savings.

But the result is beautiful. The house keeps its old wooden doors, carved windows and roof tiles. Inside, there is a modern kitchen and a bathroom, hidden behind wooden panels. The house stays cool in summer without air conditioning, because of its high ceilings and thick walls.

Now tourists often stop to take photos. Duc and Thu are proud that they saved a piece of history. "New houses are easy to build," says Thu. "Old houses, once lost, never come back."
? c | How old is the house? | *More than a hundred years old | About eighteen months old | Around fifty years old | Less than eighty years old | When Duc and Thu bought the old house in Hoi An, it was over a hundred years old. | The house was more than a hundred years old.
? c | What did Mr. Sang say about the wooden structure? | *It was still strong | It had to be replaced | It was damaged by water | It was too weak to keep | The second paragraph says so. | the main wooden structure was still strong.
? c | How long did the work take? | *Eighteen months | Six months | Three years | Twelve months | The third paragraph says so. | The work took eighteen months
? c | What does the text say about air conditioning in the house during summer? | *It stays cool in summer without air conditioning. | It needs air conditioning throughout the summer. | It stays cool only in the modern kitchen. | It gets very hot because of its high ceilings. | Because of its high ceilings and thick walls, the house stays cool in summer without air conditioning. | The house stays cool in summer without air conditioning
? c | How did the final cost of repairing the house compare with their plan? | *It was higher than planned. | It was lower than planned. | It matched their plan exactly. | It cost almost nothing. | The repair cost was higher than expected, and the couple spent nearly all their savings. | The cost was also higher than planned.

## The return of vinyl | HS
Not long ago, many people thought vinyl records would disappear forever. First came CDs, then digital downloads, and finally streaming, which lets you listen to millions of songs on your phone. But in the last few years, something surprising has happened: vinyl records have become popular again.

Many of the buyers are young people who grew up with streaming. Why are they interested in an old technology? Some say the sound is warmer and more natural. Others like the large album covers, which they see as works of art.

For many, it is about the experience. With streaming, people often skip songs after a few seconds. With a record, you choose an album, take it out carefully and listen from beginning to end. "It makes me really listen," says Bao, a twenty-year-old student who owns about forty records.

Record shops are opening again in many cities. Some also sell coffee and host small concerts, becoming meeting places for music fans.

However, vinyl is not cheap. A new record can cost three or four times more than a monthly streaming subscription. Most fans still use streaming every day and buy records only of their favourite albums.
? c | Who are many of the new vinyl buyers? | *Young people who grew up with streaming | Older collectors only | Professional musicians | Radio presenters | The second paragraph says so. | Many of the buyers are young people who grew up with streaming.
? c | What do some buyers say about the sound? | *It is warmer and more natural | It is louder | It is clearer than streaming | It is much quieter | The second paragraph says so. | Some say the sound is warmer and more natural.
? c | About how many records does Bao own? | *About forty | About four | About ten | Over four hundred | Bao, a twenty-year-old student, owns around forty vinyl records. | who owns about forty records.
? c | How often do most vinyl fans still use streaming? | *Every day | Once a week | Once a month | Not at all | Because new records are expensive, most fans still use streaming every day. | Most fans still use streaming every day
? c | Besides selling records, what do some record shops do now? | *Sell coffee and host small concerts | Give away free vinyl records | Ban fans from using streaming | Stop selling music completely | Some reopened record shops also sell coffee and host small concerts as meeting places for music fans. | Some also sell coffee and host small concerts

## Diary of a new city cyclist | TP
Monday: Today I cycled to work for the first time. The route is seven kilometres, and it took me forty minutes. Motorbikes passed very close to me, and I was scared at every junction. I arrived wet with sweat and had to change my shirt in the office toilet.

Wednesday: Second ride. I found a quieter route along the river. It is one kilometre longer, but much safer and more pleasant. I left home earlier, at half past six, when it is cooler and the traffic is lighter.

Friday: My legs hurt a lot today. A colleague who cycles every day gave me some advice: drink plenty of water, don't ride too fast at the beginning, and keep a spare shirt at work. Good idea!

Two weeks later: Cycling is getting easier. The trip now takes only thirty-two minutes. I feel more awake when I arrive at work, and I have saved money on petrol.

One month later: I have lost two kilos without changing my diet. My manager has noticed that three other colleagues have started cycling too. She is now asking the company to install a safe place to park bicycles and a shower for cyclists. I think I have started something!
? c | How long is the first route? | *Seven kilometres | One kilometre | Eight kilometres | Forty kilometres | On Monday, the writer's first cycling route to work was seven kilometres long. | The route is seven kilometres
? c | Why did the writer change to the river route? | *It is safer and more pleasant | It is shorter | It has no traffic lights | It takes half the time | The Wednesday entry explains. | but much safer and more pleasant.
? c | What advice did the colleague give? | *Drink water, start slowly and keep a spare shirt | Buy an expensive bike | Ride at night | Ride as fast as possible | The Friday entry says so. | drink plenty of water, don't ride too fast at the beginning, and keep a spare shirt at work.
? c | After two weeks, how long did the writer's trip to work take? | *Only thirty-two minutes | Forty minutes | More than an hour | Sixty minutes | After two weeks of cycling, the ride became easier and took just thirty-two minutes instead of forty. | The trip now takes only thirty-two minutes.
? c | What is the manager asking the company to install for cyclists? | *Safe bicycle parking and a shower | Free bicycles and spare shirts | New office toilets and a kitchen | Larger car parks for motorbikes | Because more staff are cycling, the manager is asking the company for safe bike parking and a shower. | a safe place to park bicycles and a shower for cyclists.

## Saving the river turtles | AN
Ten years ago, a rare species of turtle was almost extinct in a river in central Viet Nam. Fishermen often caught the turtles by accident in their nets, and people took their eggs from the sandy riverbanks to eat or sell.

A small conservation group decided to act. Instead of simply making rules, they worked with the local community. They paid fishermen to report turtle nests and to release turtles they caught. They also trained local young people to guard the nests during the nesting season.

One of these guards is Lam, a twenty-four-year-old from the village. Every night from April to July, he walks along the riverbanks looking for nests. When he finds one, he puts a fence around it to protect the eggs from animals and people. "My grandfather ate turtle eggs," he says. "Now I protect them. Times have changed."

The project has been successful. Last year, more than eight hundred baby turtles hatched and returned to the river, compared with fewer than fifty ten years ago.

Schools in the area also teach children about the turtles. Every year, students help release baby turtles into the river. Many of them say they want to work in conservation when they grow up.
? c | How did fishermen harm the turtles? | *They caught them by accident in their nets | They hunted them for sport | They polluted the river | They kept them as pets | The first paragraph explains. | Fishermen often caught the turtles by accident in their nets
? c | What did the conservation group do? | *Worked with the local community and paid fishermen to report nests | Banned all fishing | Moved the turtles to a zoo | Brought turtles from another country | The second paragraph explains. | They paid fishermen to report turtle nests and to release turtles they caught.
? c | When does Lam guard the nests? | *From April to July | From August to November | From October to January | From December to March | Lam walks along the riverbanks every night from April to July to look for and guard nests. | Every night from April to July
? c | About how many baby turtles hatched last year? | *More than eight hundred | Fewer than fifty | About two hundred | Around four hundred | Last year, over eight hundred baby turtles hatched and returned to the river. | more than eight hundred baby turtles hatched
? c | What did Lam's grandfather do with turtle eggs in the past? | *He ate the eggs. | He guarded them. | He protected them. | He released them. | Lam explains that his grandfather used to eat turtle eggs, whereas he protects them today. | My grandfather ate turtle eggs

## What makes a good manager? | WK
A large company recently asked its employees a simple question: what makes a good manager? More than two thousand people answered. The results surprised the company's directors.

Many directors expected employees to want managers with excellent technical skills. But this was not at the top of the list. The most popular answer was "a manager who listens". Employees wanted to feel that their ideas and problems were taken seriously.

The second most popular answer was clear communication. Employees said they worked better when they understood their goals and when the manager explained the reasons behind decisions. Many complained about managers who changed plans without telling them why.

Third on the list was fairness. Employees wanted managers who treated everyone equally and gave credit to the person who did the work. One employee wrote, "My worst manager presented my ideas to the director as his own."

Interestingly, very few people mentioned salary or rewards. The company has now started a training programme for its managers, focusing on listening skills and feedback. After six months, a new survey showed that employees felt more positive about their work and fewer people had left the company.
? c | How many people answered the question? | *More than two thousand | About two hundred | Around five hundred | Fewer than one thousand | Over two thousand employees answered the company's question about good managers. | More than two thousand people answered.
? c | What was the most popular answer? | *A manager who listens | Excellent technical skills | A high salary | Extra holiday time | The second paragraph says so. | The most popular answer was "a manager who listens".
? c | What did many employees complain about? | *Managers who changed plans without explaining why | Long working hours | Small offices | Old office computers | The third paragraph explains. | Many complained about managers who changed plans without telling them why.
? c | How many employees mentioned salary or rewards in the survey? | *Very few people | Most of the employees | Nearly all the directors | More than half the staff | Interestingly, very few people in the survey mentioned salary or rewards. | very few people mentioned salary or rewards.
? c | What happened six months after the company trained its managers? | *Fewer people had left the company. | More employees left their jobs. | Everyone asked for a higher salary. | Managers stopped holding meetings. | Six months after manager training began, staff felt more positive and fewer people had left. | fewer people had left the company.

## Travelling on a small budget | MS
Many young people dream of travelling but think it is too expensive. With some planning, however, it is possible to see the world without spending a lot of money.

The biggest cost is usually transport. Booking flights early, travelling on weekdays and being flexible with dates can save a lot. Overnight buses and trains are also useful, because you save the cost of one night's accommodation.

For accommodation, hostels are much cheaper than hotels, and they are a good place to meet other travellers. Some hostels have kitchens, so you can cook your own meals instead of eating in restaurants every day. Another option is staying with local families, which also helps you learn about the culture.

Food doesn't have to be expensive either. Street food and local markets are often cheaper and more delicious than tourist restaurants. A good rule is to eat where local people eat.

Finally, plan free activities. Many cities have free walking tours, where you pay the guide only what you want at the end. Parks, beaches, markets and many temples are free to visit.

Of course, it's important to have some emergency money and travel insurance. Saving money is good, but staying safe is more important.
? c | What is usually the biggest cost of travelling? | *Transport | Food | Souvenirs | Accommodation | The second paragraph says so. | The biggest cost is usually transport.
? c | Why are overnight buses and trains useful? | *They save the cost of one night's accommodation | They are faster | They are more comfortable | They include free meals | The second paragraph explains. | because you save the cost of one night's accommodation.
? c | Where does the text suggest eating? | *Where local people eat | At expensive tourist restaurants | Only inside hotel dining rooms | At airport cafés every day | The text gives a rule to eat where local people eat because it is cheaper and tastier. | A good rule is to eat where local people eat.
? c | How do you pay the guide on a free walking tour? | *You pay what you want at the end. | You pay a fixed price at the start. | You pay for the guide's bus ticket. | You pay the same price as a hotel. | On free walking tours, you only pay the guide whatever amount you want at the end. | you pay the guide only what you want at the end.
? c | According to the last paragraph, what is more important than saving money? | *Staying safe | Booking cheap flights | Finding free tours | Cooking at hostels | The writer ends by saying that saving money is good, but staying safe is more important. | staying safe is more important.

## The storm on the island | NW
Last September, I was on holiday on a small island when a big storm arrived. The weather forecast had warned about it, but I didn't think it would be so strong.

In the afternoon, the sky turned dark grey and the wind began to blow hard. The hotel staff told all guests to stay inside and close the windows. They also told us that the ferries to the mainland were cancelled for at least two days.

By evening, the storm was very strong. The wind was so loud that we couldn't hear each other talk. Trees fell in the street, and the electricity went off at about nine o'clock. The hotel had a generator, but it only worked for the kitchen and a few lights.

The staff were amazing. They cooked dinner for everyone by candlelight and told stories about other storms they had experienced. Some guests played cards, and a child played the guitar. It was frightening, but also a strange kind of adventure.

The next morning, the sun came out. The island looked terrible, with branches and rubbish everywhere. Guests and staff worked together to clean the hotel garden. I stayed two more days than planned, and I left with new friends and a lot of respect for the island's people.
? c | What did the hotel staff tell the guests to do? | *Stay inside and close the windows | Leave the island | Go to the beach | Move to another hotel | The second paragraph explains. | The hotel staff told all guests to stay inside and close the windows.
? c | For how long were the ferries cancelled? | *At least two days | Only two hours | Just one afternoon | Less than one day | The hotel staff warned guests that ferries to the mainland were cancelled for at least two days. | the ferries to the mainland were cancelled for at least two days.
? c | What did the hotel's generator provide power for? | *The kitchen and a few lights | Every guest room in the hotel | All the rooms and air conditioners | Only the ferry office near the sea | When the electricity failed, the generator worked only for the kitchen and a few lights. | it only worked for the kitchen and a few lights.
? c | How did the writer describe the night? | *Frightening but also an adventure | Boring | Completely relaxing | Silent and peaceful | The fourth paragraph says so. | It was frightening, but also a strange kind of adventure.
? c | When did the writer leave the island? | *Two days later than planned | Two days earlier than planned | On the ferry that same night | Early the next morning | Because of the storm, the writer stayed on the island two more days than planned. | I stayed two more days than planned
"""

PASSAGES["B1"] += """
## Grandma goes online | PF
When my grandmother turned seventy-five, my cousins and I gave her a tablet. She looked at it nervously and said, "I'm too old for this. I'll break it." We promised to teach her.

The first lessons were slow. She didn't understand why the screen changed when she touched it by accident, and she was afraid of pressing the wrong button. We wrote simple instructions on a piece of paper: how to turn it on, how to answer a video call and how to look at photos.

After a few weeks, something changed. She started calling us herself. She discovered that she could watch old Vietnamese films and listen to music from her youth. Then she joined an online group for people from her home village, and she found two friends she hadn't seen for fifty years.

Now she uses the tablet every day. She reads the news, looks for recipes and sends us messages with a lot of emojis. She even taught her friend next door how to make video calls.

Of course, there are some problems. Once she almost gave her bank details to a stranger who sent her a message. Now we have taught her to be careful online. But overall, the tablet has made her life richer. "I'm not lonely any more," she says.
? c | How old was the grandmother when she got the tablet? | *Seventy-five | Fifty | Sixty | Eighty-five | The writer and their cousins gave the grandmother a tablet when she turned seventy-five. | When my grandmother turned seventy-five
? c | What did the grandchildren write on paper? | *Simple instructions | Her passwords | A list of films | Her bank details | The second paragraph says so. | We wrote simple instructions on a piece of paper
? c | What did she find in the online group? | *Two friends she hadn't seen for fifty years | A new job | A doctor | Her old school teacher | The third paragraph says so. | she found two friends she hadn't seen for fifty years.
? c | What problem did the grandmother nearly have online? | *She almost gave her bank details to a stranger. | She sent all her savings to a stranger. | She broke the tablet screen on the first day. | She lost touch with her old village friends. | Once she almost gave her bank details to a stranger, so the family taught her to be careful. | Once she almost gave her bank details to a stranger
? c | Who did the grandmother teach how to make video calls? | *Her friend next door | The writer and the cousins | Two friends from fifty years ago | A stranger who sent a message | The grandmother even taught her next-door friend how to make video calls. | She even taught her friend next door how to make video calls.

## The library on wheels | ED
In many villages in the mountains, there are no libraries, and children have very few books at home. Two years ago, a young teacher named Thao decided to do something about it.

Thao bought an old van, painted it bright yellow and filled it with more than a thousand children's books. Most of the books were donated by people in the city after she posted about her idea online.

Every Saturday and Sunday, Thao drives the van to a different village. When the children hear the music from the van, they run to meet it. They can borrow up to three books each, and Thao returns two weeks later to collect them and lend new ones.

Thao also reads stories to the younger children and organises games. For many children, it is the first time they have chosen a book themselves. "At first, some children only looked at the pictures," Thao says. "Now they ask me for longer stories."

The project is not easy. The roads are often bad, especially in the rainy season, and the van has broken down several times. Thao pays for petrol with her own money and donations. But she has no plans to stop. Next year, she hopes to buy a second van and find another driver.
? c | Why did Thao start the project? | *Village children had very few books | She wanted to sell books | Her school asked her to | She needed a weekend job | The first paragraph explains. | children have very few books at home.
? c | How many books are in the van? | *More than a thousand | About two hundred | Around five hundred | Fewer than a hundred | Thao filled her bright yellow van with over a thousand donated children's books. | filled it with more than a thousand children's books.
? c | How many books can each child borrow? | *Up to three | Only one | Up to ten | Up to five | The third paragraph says so. | They can borrow up to three books each
? c | How is the petrol for the van paid for? | *With Thao's own money and donations | By the local government | With fees paid by the village children | By selling old books in the city | Thao pays for the van's petrol using her own money and donations. | Thao pays for petrol with her own money and donations.
? c | What does Thao hope to do next year? | *Buy a second van and find another driver | Stop driving in the mountain villages | Build a big library in the city | Charge money for each borrowed book | Thao plans to continue and hopes to buy a second van and find another driver next year. | she hopes to buy a second van and find another driver.

## The farmers' market | FD
Every Sunday morning, a car park near the university becomes a farmers' market. About forty farmers from the surrounding countryside come to sell their products directly to customers.

The market started five years ago with only eight stalls. The organiser, Mr. Hai, wanted to help small farmers earn more money. When farmers sell to supermarkets, they often receive a very low price. At the market, they set their own prices and keep all the money.

Customers like the market because the food is very fresh. Most vegetables are picked the day before, and many farmers grow them without chemicals. You can also talk to the farmers and ask how the food was grown. Mrs. Tam, who sells mushrooms, says, "My customers know my name and my farm. That trust is important."

However, prices are sometimes higher than in supermarkets. Mr. Hai explains that small farms cannot produce as much as big farms, so their costs are higher. But many customers are happy to pay a little more for quality.

The market has also become a social event. There are live music, cooking demonstrations and activities for children. Many families now spend their whole Sunday morning there.
? c | How many farmers come to the market? | *About forty | Only eight | About fifteen | Over four hundred | About forty farmers from the surrounding countryside sell their products at the Sunday market. | About forty farmers from the surrounding countryside come
? c | Why did Mr. Hai start the market? | *To help small farmers earn more money | To sell his own food | To help the university | To offer lower prices than supermarkets | The second paragraph explains. | Mr. Hai, wanted to help small farmers earn more money.
? c | What does Mrs. Tam sell? | *Mushrooms | Tomatoes | Rice | Potatoes | The third paragraph says so. | Mrs. Tam, who sells mushrooms
? c | How do prices at the farmers' market compare with supermarket prices? | *They are sometimes higher than in supermarkets. | They are always lower than in supermarkets. | They are set by the supermarket owners. | They are the exact same every Sunday. | Because small farms have higher costs, prices at the market are sometimes higher than in supermarkets. | prices are sometimes higher than in supermarkets.
? c | Besides buying food, what can visitors enjoy at the market? | *Live music, cooking demonstrations and children's activities | Free supermarket vouchers and farm tours | Film shows and cheap clothes stalls | Quiet study rooms for university students | The market has become a social event with live music, cooking demonstrations, and children's activities. | There are live music, cooking demonstrations and activities for children.

## Getting ready for an interview | WK
A job interview can be stressful, but good preparation makes a big difference. Here are some tips from recruiters.

First, research the company. Look at its website and read recent news about it. Interviewers often ask, "Why do you want to work here?" A good answer shows that you know what the company does and why it interests you.

Second, prepare examples from your experience. Instead of saying "I'm a good team player," describe a real situation where you worked in a team and what you achieved. Specific stories are more convincing than general words.

Third, think about your appearance and arrive on time. Plan your route the day before and aim to arrive ten minutes early. Being late gives a very bad first impression.

During the interview, listen carefully and don't be afraid to take a moment before you answer. It is better to think for a few seconds than to give a confused answer.

At the end, the interviewer will usually ask if you have any questions. Always prepare one or two. Asking about the team or the training shows that you are really interested. Finally, send a short thank-you email after the interview. Many candidates forget this simple step.
? c | What question do interviewers often ask? | *Why do you want to work here? | How old are you? | Where do you live? | What are your parents' jobs? | The second paragraph says so. | Interviewers often ask, "Why do you want to work here?"
? c | What is more convincing than general words? | *Specific stories from real situations | A long CV | Expensive clothes | Very fast answers | The third paragraph says so. | Specific stories are more convincing than general words.
? c | How early should you aim to arrive? | *Ten minutes early | Two minutes early | One hour early | Ten minutes late | Recruiters advise planning your route ahead so you aim to arrive ten minutes early. | aim to arrive ten minutes early.
? c | What should you do before answering an interview question? | *Take a few seconds to think first. | Answer every question immediately. | Give a quick, confused answer. | Ask the interviewer to answer instead. | Taking a few seconds to think is better than giving a confused answer right away. | It is better to think for a few seconds than to give a confused answer.
? c | What simple step after the interview do many candidates forget? | *Sending a short thank-you email | Planning their route to the office | Looking at the company website | Preparing stories about teamwork | The final paragraph notes that many candidates forget to send a short thank-you email afterwards. | Many candidates forget this simple step.

## Volunteering at the children's hospital | HE
Every Wednesday afternoon, Mai, a university student, goes to the children's hospital. She is not a doctor or a nurse. She is a volunteer who plays with children who have to stay in hospital for a long time.

Mai joined the volunteer programme a year ago. Before she started, she had two days of training. She learned how to wash her hands properly, how to talk to sick children and their parents, and what to do if a child becomes upset.

In the playroom, Mai and other volunteers read stories, draw pictures and play board games with the children. Some children are too ill to leave their beds, so the volunteers visit them in their rooms. "For a few hours, they can forget that they are sick," Mai says.

The volunteers also help parents. Many parents stay at the hospital all day and are very tired. When a volunteer plays with their child, they can take a short break, have a coffee or make a phone call.

Sometimes the work is sad. Mai remembers a little boy who was very ill. But many children recover and go home. Last month, a girl who had been in hospital for six months sent Mai a drawing with the words "Thank you for playing with me."
? c | What does Mai do at the hospital? | *Plays with children who stay a long time | Works as a nurse | Cleans the rooms | Gives medicine to patients | The first paragraph explains. | She is a volunteer who plays with children who have to stay in hospital for a long time.
? c | How long was the training? | *Two days | One afternoon | Two weeks | Six months | Before volunteering, Mai completed two days of training at the hospital. | she had two days of training.
? c | How do volunteers help parents? | *They let parents take a short break | They pay hospital bills | They cook meals | They drive them home | The fourth paragraph explains. | When a volunteer plays with their child, they can take a short break
? c | Why do volunteers sometimes visit children in their rooms? | *Some children are too ill to leave their beds. | The hospital does not have a playroom. | Parents do not allow children in the playroom. | Volunteers are not allowed in the playroom. | Some sick children are too ill to leave their beds, so volunteers visit them in their rooms. | Some children are too ill to leave their beds
? c | What did a girl who stayed in the hospital for six months send Mai? | *A thank-you drawing | A new board game | A picture storybook | A volunteer guide | Last month, a girl who recovered sent Mai a drawing thanking her for playing with her. | a girl who had been in hospital for six months sent Mai a drawing

## A noisy city | PT
If you ask people what they dislike about living in a big city, many will say the same thing: noise. Traffic, construction, karaoke and loud music from shops can continue from early morning until late at night.

Noise is not only annoying. Doctors say that living with a lot of noise can cause stress, sleep problems and headaches. Over many years, it may even increase the risk of heart disease. Children who go to school near busy roads may find it harder to concentrate.

Some cities are trying to reduce noise. They plant trees along busy roads, which can absorb some sound. They also build quieter road surfaces and create pedestrian zones where cars are not allowed. In some places, construction work is not allowed after ten at night.

Individuals can also make small changes. Thick curtains and double windows help keep noise out of homes. Many people use earplugs or play soft background sounds, like rain, to help them sleep.

But some experts say the best solution is to change our habits. If fewer people used motorbikes and cars and more people used public transport or bicycles, cities would be much quieter. That would also make the air cleaner.
? c | What do many people dislike about living in a big city? | *Noise | Prices | Weather | Distances | The first paragraph says so. | many will say the same thing: noise.
? c | What can noise cause, according to doctors? | *Stress, sleep problems and headaches | Better concentration | Lower blood pressure | Deeper sleep | The second paragraph says so. | living with a lot of noise can cause stress, sleep problems and headaches.
? c | After what time is construction not allowed in some places? | *Ten at night | Ten in the morning | Three in the afternoon | Six in the evening | To limit noise, some places ban construction work after ten at night. | construction work is not allowed after ten at night.
? c | What can trees planted along busy roads do? | *Absorb some sound | Stop all traffic noise | Replace thick curtains | Keep shops quiet at night | Cities plant trees along busy roads because the trees can absorb some sound. | which can absorb some sound.
? c | What do some experts say is the best solution to city noise? | *To change our habits | To wear earplugs every day | To close all city shops | To use thicker curtains | Some experts say the best solution is changing our transport habits instead of using only earplugs. | some experts say the best solution is to change our habits.

## The bird on the balcony | AN
One rainy morning, I found a small bird on my balcony. It was sitting very still, and one of its wings was hanging down. I think it had hit the window in the storm.

I didn't know what to do, so I called a wildlife rescue centre. A volunteer told me not to give the bird food or water, because this can be dangerous. Instead, she told me to put it gently in a cardboard box with small holes and a soft towel, and to keep it in a quiet, dark place.

That afternoon, I took the box to the rescue centre. A vet examined the bird and said its wing was not broken, just hurt. It needed rest for about two weeks.

During those two weeks, the centre sent me photos of the bird. It was eating well and slowly started to move its wing again. The vet told me that many birds hit windows, especially big glass windows that reflect the sky.

When the bird was ready, the centre invited me to help release it. We opened the box in a park near my home, and the bird flew straight up into a tree. Since then, I have put stickers on my windows to help birds see the glass.
? c | Why was the bird hurt? | *It probably hit the window in the storm | A cat attacked it | It was very old | A tree branch fell on it | The first paragraph explains. | I think it had hit the window in the storm.
? c | What did the volunteer say not to do? | *Give the bird food or water | Touch the box | Call a vet | Put it in a box | The second paragraph says so. | not to give the bird food or water, because this can be dangerous.
? c | What did the vet say about the bird's wing? | *It was not broken, just hurt. | It was badly broken in two places. | It was too weak to move again. | It only needed food and water. | After examining the bird, the vet said its wing was hurt rather than broken. | its wing was not broken, just hurt.
? c | How long did the bird need to rest? | *About two weeks | Just one afternoon | About two days | More than two months | The vet explained that the bird needed to rest for about two weeks. | It needed rest for about two weeks.
? c | Why did the writer put stickers on their windows? | *To help birds see the glass | To keep rainwater off the balcony | To make the flat darker inside | To stop the wind during storms | Because many birds hit big glass windows, the writer added stickers to help birds see the glass. | I have put stickers on my windows to help birds see the glass.

## The step challenge | TE
Last spring, the company where I work started a step challenge. Everyone downloaded the same fitness app, and teams of five competed to walk the most steps in a month.

At the beginning, I walked about four thousand steps a day, mostly between my car and my desk. Our team was in last place after the first week. So we made a plan. We parked further from the office, used the stairs instead of the lift and went for a walk together after lunch.

The competition became very exciting. People checked the scores every morning, and some colleagues started walking around the office during phone calls. One team even walked to a restaurant five kilometres away for a team dinner.

By the end of the month, I was walking more than ten thousand steps a day. Our team finished in third place out of twelve. The winning team walked over two million steps in total.

The challenge was fun, but the real benefits were bigger. I sleep better, and I have more energy in the afternoon. I also know my colleagues better, because we talked a lot on our walks. The challenge has finished, but our team still goes for a walk after lunch every day.
? c | How many people were in each team? | *Five | Three | Twelve | Twenty | In the company step challenge, teams of five people competed for a month. | teams of five competed
? c | How many steps did the writer walk at the beginning? | *About four thousand a day | About ten thousand a day | About two thousand a day | About six thousand a day | The second paragraph says so. | I walked about four thousand steps a day
? c | What did one team do? | *Walked five kilometres to a restaurant | Ran a marathon | Cheated with the app | Hired a fitness coach | The third paragraph says so. | One team even walked to a restaurant five kilometres away
? c | Where did the writer's team finish in the challenge? | *In third place | In first place | In second place | In last place | By walking much more each day, the writer's team finished in third place out of twelve. | Our team finished in third place out of twelve.
? c | What habit has the team kept since the challenge ended? | *Going for a walk after lunch every day | Parking closer to the office entrance | Using the lift instead of the stairs | Walking only four thousand steps a day | Even though the challenge has finished, the team still goes for a daily walk after lunch. | our team still goes for a walk after lunch every day.

## My first budget | MS
When I moved into my first flat at twenty-two, I had a job, a salary and, for the first time, no parents to help me with money. After two months, I had a problem: I didn't know where my money went. At the end of each month, my bank account was almost empty.

A friend advised me to make a budget. I wrote down everything I spent for one month, even small things like coffee and snacks. The results were shocking. I spent more on eating out and food delivery than on rent!

So I made a plan using a simple rule. Fifty percent of my salary goes to needs, like rent, bills and food. Thirty percent goes to wants, like eating out, clothes and entertainment. And twenty percent goes to savings.

The first months were difficult. I had to say no to some evenings out, and I learned to cook cheap meals. But I also found free activities, like walking in the park and going to free concerts.

After a year, I had saved enough money for an emergency fund of three months' living costs. When my laptop broke last month, I could buy a new one without borrowing money. That felt wonderful.
? c | How old was the writer when moving into the first flat? | *Twenty-two | Eighteen | Twenty | Thirty | The writer moved into their first flat at the age of twenty-two. | When I moved into my first flat at twenty-two
? c | What did the writer spend more on than rent? | *Eating out and food delivery | Clothes | Transport | Furniture | The second paragraph says so. | I spent more on eating out and food delivery than on rent!
? c | What percentage of the salary goes to savings? | *Twenty percent | Thirty percent | Fifty percent | Ten percent | The third paragraph explains. | twenty percent goes to savings.
? c | How did the writer manage to buy a new laptop? | *Without borrowing any money | By borrowing from a friend | By asking parents for help | By spending the rent money | Thanks to their emergency fund, the writer bought a new laptop without borrowing money. | I could buy a new one without borrowing money.
? c | What kind of activities did the writer find to keep costs low? | *Free activities | Expensive evenings out | Costly restaurant meals | Paid weekend concerts | To save money, the writer found free activities like walking in the park and going to free concerts. | I also found free activities

## The school garden | EN
Two years ago, there was an empty piece of land behind our school. It was full of rubbish and weeds. Our biology teacher, Mr. Long, had an idea: why not turn it into a garden?

The students in my class agreed to help. First, we cleaned the land. It took three weekends to remove all the rubbish. Then parents donated tools, seeds and young plants. A local farmer came to teach us how to prepare the soil and plant vegetables.

Now the garden has vegetables, herbs, fruit trees and flowers. Each class is responsible for one part of the garden. Students water the plants before school and remove weeds during break time.

The garden is also used for lessons. In biology, we study plants and insects. In maths, we measure how fast the plants grow. Some vegetables are used in the school canteen, and students who never liked vegetables now eat them, because they grew them themselves!

Last month, the garden won a prize in a competition for green schools in the city. The prize money will be used to build a small greenhouse. Mr. Long says the most important result is that students now understand where their food comes from.
? c | What was behind the school two years ago? | *An empty piece of land full of rubbish | A football field | A car park | A small greenhouse | The first paragraph says so. | there was an empty piece of land behind our school.
? c | How many weekends did it take to remove the rubbish? | *Three weekends | One weekend | Two months | Six weekends | The class spent three weekends removing all the rubbish from the land behind the school. | It took three weekends to remove all the rubbish.
? c | How is the garden used in maths lessons? | *Students measure how fast the plants grow | Students count the visitors | Students sell vegetables | Students calculate the cost of seeds | The fourth paragraph says so. | In maths, we measure how fast the plants grow.
? c | What happened to the school garden last month? | *It won a prize in a city competition. | It was closed to remove weeds. | It lost a green schools contest. | It was turned back into empty land. | Last month, the garden won a prize in a city competition for green schools. | the garden won a prize in a competition for green schools in the city.
? c | What will the prize money be used for? | *To build a small greenhouse | To buy new biology books | To pay the local farmer | To buy tools and seeds for parents | The school will use the prize money to build a small greenhouse. | The prize money will be used to build a small greenhouse.

## Three days in Hue | TR
Hue was the capital of Viet Nam for more than a hundred years, and it is full of history. Last month, I spent three days there, and it was one of my best trips.

On the first day, I visited the Imperial City. It is a huge area with palaces, gates and gardens, surrounded by walls and a moat. Some buildings were damaged during the war, but many have been restored. I spent five hours walking around and still didn't see everything.

On the second day, I rented a bicycle and visited some royal tombs outside the city. Each tomb is different. My favourite was in a quiet garden with a lake and pine trees. It was peaceful, and there were few tourists.

In the evening, I took a boat trip on the Perfume River. Local singers performed traditional music on the boat, and we released small paper lanterns onto the water.

Hue is also famous for its food. I tried bun bo Hue, a spicy beef noodle soup, and many small cakes made from rice flour. The food is spicier than in other parts of Viet Nam.

I left Hue feeling that I understood my country's history much better.
? c | What was Hue in the past? | *The capital of Viet Nam | A fishing village | A university town | A busy port city | The first paragraph says so. | Hue was the capital of Viet Nam for more than a hundred years
? c | How long did the writer spend in the Imperial City? | *Five hours | One hour | Three days | Twelve hours | On the first day, the writer spent five hours walking around the Imperial City. | I spent five hours walking around
? c | How did the writer visit the royal tombs? | *By bicycle | By bus | On foot | By motorbike | The third paragraph says so. | I rented a bicycle and visited some royal tombs
? c | How many tourists were at the writer's favourite royal tomb? | *There were few tourists. | It was crowded with tourists. | Hundreds of tour groups visited. | Tour boats stopped right outside. | The writer's favourite tomb was peaceful because there were very few tourists there. | there were few tourists.
? c | How does food in Hue compare with food in other parts of Viet Nam? | *It is spicier. | It is much milder. | It has no beef dishes. | It is less well known. | The fifth paragraph notes that food in Hue is spicier than in other parts of Viet Nam. | The food is spicier than in other parts of Viet Nam.

## Treasure hunting with a phone | HS
Have you heard of geocaching? It is a hobby that combines technology, walking and a little adventure. Millions of people around the world do it.

The idea is simple. People hide small containers, called caches, in interesting places, such as parks, forests or near old buildings. They then post the location online using GPS coordinates. Other players use an app on their phones to find the caches.

Inside each cache, there is usually a small notebook where finders write their names and the date. Some caches also contain small objects, like keyrings or toys. The rule is that if you take something, you must leave something of equal or greater value.

My friend Quang started geocaching last year. "I love it because it takes me to places I never knew existed," he says. In our city alone, there are more than three hundred caches. Some are easy to find, but others are very well hidden and can take hours.

There are also some important rules. You should never damage nature or private property, and you should be careful that other people don't see you, so the cache stays secret. Quang says the hobby has made him more patient and more observant, and he has met many other players at events.
? c | What are caches? | *Small hidden containers | Phone apps | Old buildings | GPS signals | The second paragraph explains. | People hide small containers, called caches
? c | What is usually inside a cache? | *A small notebook | Money | A map | A compass | The third paragraph says so. | there is usually a small notebook where finders write their names and the date.
? c | How many caches are there in the city? | *More than three hundred | About thirty | Fewer than fifty | Around one hundred | Quang says there are more than three hundred caches hidden in their city alone. | there are more than three hundred caches.
? c | What is the rule if you take a small object from a cache? | *Leave something of equal or greater value | Take the small notebook home with you | Tell other people nearby about the spot | Leave the container empty for the next finder | Geocaching rules say that if you take an object, you must leave something of equal or greater value. | you must leave something of equal or greater value.
? c | How has Quang met many other geocaching players? | *By going to events | By entering private yards | By leaving phone numbers | By hiding boxes in shops | Quang says he has met many other geocaching players at events. | he has met many other players at events.

## Can you trust online reviews? | SH
Before buying a product or choosing a restaurant, most people read online reviews. Reviews can be very useful, but not all of them can be trusted.

Some companies pay people to write positive reviews about their products. Others write negative reviews about their competitors. Experts think that a significant number of reviews on some websites are fake.

How can you spot a fake review? There are some warning signs. Be careful if many reviews are posted on the same day, or if they all use similar words and phrases. Very short reviews with only five stars and no details are also suspicious. Real reviews usually mention specific details, both good and bad.

It is also useful to look at the reviewer's profile. If a person has written hundreds of reviews in a short time, or only gives five stars, they may not be a real customer.

Another tip is to read the middle reviews, with three or four stars. These are often the most honest and balanced. They tell you both what is good and what could be better.

Finally, don't depend on reviews alone. Ask friends and family for their opinions too. Personal recommendations are still one of the best ways to make a good choice.
? c | Why can't all reviews be trusted? | *Some are written by people who are paid | Reviews are always negative | Reviewers never use the products | Only five-star reviews are allowed | The second paragraph explains. | Some companies pay people to write positive reviews about their products.
? c | Which is a warning sign of fake reviews? | *Many reviews posted on the same day | Reviews with details | Reviews with three stars | Reviews with four stars | The third paragraph says so. | if many reviews are posted on the same day
? c | What do real reviews usually include? | *Specific details, both good and bad | Only five stars with short praise | The exact same words as other reviews | Hundreds of comments on the same day | Real reviews usually mention specific good and bad details rather than just giving five stars. | Real reviews usually mention specific details, both good and bad.
? c | Which reviews are often the most honest? | *Middle reviews with three or four stars | Very short five-star reviews | Reviews posted all on one day | Reviews paid for by companies | Middle reviews with three or four stars are often the most honest and balanced. | read the middle reviews, with three or four stars.
? c | Besides reading online reviews, what does the text advise you to do? | *Ask friends and family for their opinions | Depend only on online reviews | Read only five-star reviews | Ignore all three-star reviews | The last paragraph advises not depending on reviews alone and asking friends and family too. | don't depend on reviews alone.

## Grandma's recipe book | FD
When my grandmother died two years ago, she left a small notebook. Inside were more than eighty recipes written in her neat handwriting, some of them over fifty years old.

Many of the recipes were for dishes I remembered from my childhood: her sweet and sour soup, her braised fish and the sticky rice cakes she made for Tet. But some recipes were missing important information. She often wrote "a little salt" or "cook until it smells right," because she cooked from experience, not exact measurements.

I decided to try to cook every recipe in the book. It took me more than a year. For the difficult ones, I asked my mother and my aunts for help. They remembered how Grandma made them and helped me find the right amounts.

Some dishes failed many times. My first rice cakes were too hard, and my braised fish was too salty. But slowly, the food started to taste like Grandma's.

Last Tet, I cooked a big meal using her recipes for the whole family. My mother cried when she tasted the soup. Now I am typing all the recipes with clear measurements, so my children can cook them one day. I also added notes about the memories each dish brings back.
? c | How many recipes were in the notebook? | *More than eighty | About twenty | Fewer than fifty | Around sixty | The grandmother's notebook held more than eighty handwritten recipes. | more than eighty recipes
? c | Why were some recipes missing information? | *The grandmother cooked from experience, not exact measurements | Pages were lost | They were written in another language | She kept the amounts secret | The second paragraph explains. | she cooked from experience, not exact measurements.
? c | Who helped the writer with difficult recipes? | *The mother and aunts | A professional chef | Friends from school | An online cooking group | The third paragraph says so. | I asked my mother and my aunts for help.
? c | What happened to the writer's first sticky rice cakes? | *They were too hard. | They were too salty. | They were completely perfect. | They tasted like Grandma's right away. | Some early tries failed, and the writer's first sticky rice cakes turned out too hard. | My first rice cakes were too hard
? c | How is the writer recording the recipes now? | *Typing them with clear measurements | Leaving the measurements unclear | Keeping only the soup recipes | Copying Grandma's vague notes | Now the writer is typing all the recipes with clear measurements so future children can cook them. | Now I am typing all the recipes with clear measurements

## When the lights went out | HF
Last Tuesday evening, there was a power cut in our whole neighbourhood. It started at seven o'clock, just as my family was starting dinner, and it lasted for almost five hours.

At first, everyone was annoyed. My brother was in the middle of an online game, and my father was watching football. The fridge stopped working, and it was very hot without the fan. We looked for candles and found three in a kitchen drawer.

We finished dinner by candlelight. Without the TV or phones, we started talking. My father told us stories about his childhood in the countryside, when there was no electricity at all. My brother and I had never heard many of these stories before.

After dinner, we went outside, because it was cooler. Many neighbours were sitting outside too. Children played games in the street, and the adults chatted. An old man played the guitar, and some people sang along.

When the power came back at midnight, everyone cheered, but some people looked a little disappointed. The next day, my mother said, "Maybe we should have an evening without electricity once a month." We all laughed, but I think she was half serious.
? c | How long did the power cut last? | *Almost five hours | About thirty minutes | Around two hours | More than twelve hours | The power cut started at seven o'clock and lasted almost five hours until midnight. | it lasted for almost five hours.
? c | How many candles did they find? | *Three | Five | One | Six | The second paragraph says so. | found three in a kitchen drawer.
? c | What did the father talk about? | *His childhood without electricity | Football | His job | The latest news | The third paragraph says so. | My father told us stories about his childhood in the countryside
? c | Where did many neighbours go after dinner during the power cut? | *Outside in the street | Inside their hot kitchens | To a café with electricity | Into their dark bedrooms | Because it was cooler outside, many neighbours went out and sat in the street too. | Many neighbours were sitting outside too.
? c | How often did the mother suggest having an evening without electricity? | *Once a month | Every Tuesday | Once a year | Every evening | The next day, the mother suggested having an evening without electricity once a month. | Maybe we should have an evening without electricity once a month.

## First weeks in Melbourne | ED
Three months ago, I moved to Melbourne, Australia, to study for a master's degree. I had studied English for years, but the first weeks were still a shock.

The biggest surprise was the Australian accent. People spoke quickly and used words I had never heard, like "arvo" for afternoon. In the first lectures, I recorded everything so I could listen again at home.

The teaching style was also very different. In Viet Nam, I was used to listening to the teacher and taking notes. Here, students are expected to discuss, ask questions and even disagree with the lecturer. At first, I was too nervous to speak. My tutor encouraged me, saying that my opinion was valuable.

Daily life brought other challenges. Rent is very expensive, so I share a house with four other students. Food is expensive too, so I cook most of my meals. I found an Asian supermarket where I can buy rice and fish sauce.

The weather surprised me most. Melbourne can have four seasons in one day: sunny in the morning, cold and rainy in the afternoon.

Now things are getting easier. I have made friends from many countries, and last week I asked a question in a lecture for the first time.
? c | Why did the writer move to Melbourne? | *To study for a master's degree | To work | To visit family | To teach Vietnamese | The first paragraph says so. | to study for a master's degree.
? c | What does "arvo" mean? | *Afternoon | Breakfast | Weekend | Morning | The second paragraph explains. | like "arvo" for afternoon.
? c | What are students in Melbourne expected to do in class? | *Discuss, ask questions and even disagree | Only listen quietly and take notes | Record lectures without speaking at all | Wait three months before asking anything | In Melbourne, students are expected to discuss, ask questions, and even disagree with the lecturer. | students are expected to discuss, ask questions and even disagree with the lecturer.
? c | How many other students does the writer share a house with? | *Four | Two | Three | Ten | Because rent is high, the writer shares a house with four other students. | I share a house with four other students.
? c | What did the writer do in a lecture for the first time last week? | *Asked a question | Gave a full lecture | Stopped taking any notes | Refused to speak to the tutor | Last week, the writer felt confident enough to ask a question in a lecture for the first time. | last week I asked a question in a lecture for the first time.

## The charity shop | SH
On a busy street in the city centre, there is a shop that looks like any other clothes shop. But everything inside has been donated, and all the profits go to help homeless people.

The shop opened four years ago. It is run by a manager and about twenty volunteers, most of them retired people and students. They sort the donations, wash and repair clothes, and arrange them in the shop.

People donate all kinds of things: clothes, shoes, books, toys and kitchen items. Some donations are almost new. Last month, someone donated a wedding dress that had never been worn. It sold for two hundred dollars in one day.

Prices are low, so the shop is popular with students and families who don't have much money. But many customers come simply because they like finding unusual things. "Every visit is different," says one regular customer. "You never know what you'll find."

Last year, the shop raised about thirty thousand dollars. The money paid for meals, warm blankets and job training for homeless people.

The manager says the shop also helps the environment. Thousands of items that would have been thrown away are used again. "Our motto is simple: give, buy, help," she says.
? c | Where do the shop's profits go? | *To help homeless people | To the volunteers | To a school | To a local hospital | The first paragraph says so. | all the profits go to help homeless people.
? c | About how many volunteers work at the shop? | *About twenty | About four | About eight | Over two hundred | A manager and about twenty volunteers run the charity shop. | about twenty volunteers
? c | What happened to the wedding dress? | *It sold in one day | It was given away | It was kept by a volunteer | It stayed unsold for months | The third paragraph says so. | It sold for two hundred dollars in one day.
? c | Why do many customers visit the shop even if they don't need low prices? | *Because they like finding unusual things | Because the shop sells new designer clothes | Because everything inside is completely free | Because they want to meet the retired manager | Many customers come to the charity shop simply because they enjoy finding unusual things. | many customers come simply because they like finding unusual things.
? c | About how much money did the shop raise last year? | *About thirty thousand dollars | About two hundred dollars | About four thousand dollars | Over three hundred thousand dollars | Last year, the shop raised about thirty thousand dollars to help homeless people. | Last year, the shop raised about thirty thousand dollars.

## Coffee culture in Viet Nam | FD
Coffee is a big part of daily life in Viet Nam. In cities and small towns, there are cafés on almost every street, and people of all ages meet there to talk, work or simply watch the world go by.

Coffee was brought to Viet Nam in the nineteenth century. Today, the country is one of the largest coffee producers in the world. Most of the coffee is grown in the Central Highlands, where the climate is perfect for it.

Vietnamese coffee is strong and is usually made with a small metal filter that sits on top of the cup. The most famous drink is iced coffee with sweetened condensed milk. It is sweet, strong and very refreshing on a hot day.

There are also some unusual coffee drinks. Egg coffee, made with egg yolk, sugar and coffee, was invented in Ha Noi when fresh milk was difficult to find. Coconut coffee and salt coffee are also popular.

Cafés are not only about drinks. For many people, they are places to meet friends, have business meetings or study. Some cafés open very early, at five in the morning, for workers who want a coffee before work. Visiting a café is one of the best ways to understand daily life in Viet Nam.
? c | Where is most Vietnamese coffee grown? | *In the Central Highlands | In the Mekong Delta | Near Ha Noi | Along the central coast | The second paragraph says so. | Most of the coffee is grown in the Central Highlands
? c | What is used to make Vietnamese coffee? | *A small metal filter | A large machine | A paper bag | A glass teapot | The third paragraph says so. | usually made with a small metal filter that sits on top of the cup.
? c | Where was egg coffee invented? | *In Ha Noi | In the Central Highlands | In Ho Chi Minh City | In Da Nang | Egg coffee was invented in Ha Noi when fresh milk was difficult to find. | was invented in Ha Noi
? c | Why was egg coffee invented in Ha Noi? | *Fresh milk was difficult to find. | Eggs were much cheaper than coffee. | Sweetened condensed milk was too sweet. | Customers disliked iced coffee on hot days. | People in Ha Noi created egg coffee because fresh milk was difficult to find at the time. | when fresh milk was difficult to find.
? c | What is true about café opening times in Viet Nam? | *Some open very early, at five in the morning. | All cafés open at twelve o'clock noon. | None open early before workers start. | Most close every day at five in the morning. | Some cafés open as early as five in the morning for people wanting coffee before work. | Some cafés open very early, at five in the morning

## Masks and dirty air | HE
On some days, the air in our city is so polluted that you can't see the tall buildings in the distance. The air looks grey, and many people wear masks when they go outside.

The main causes of air pollution in big cities are traffic, factories, construction and burning rubbish or crop waste. The pollution is often worse in winter, when there is less wind and cold air traps the dirty air close to the ground.

Polluted air contains tiny particles that can enter deep into the lungs. Over time, they can cause breathing problems, heart disease and other illnesses. Children, older people and people with asthma are most at risk.

Not all masks protect equally. Simple cloth masks stop dust but not the smallest particles. Special masks that fit tightly around the face are much more effective. It is also a good idea to check the air quality on an app before going out and to avoid exercising outdoors on very polluted days.

However, masks only protect individuals. To really solve the problem, cities need cleaner public transport, more green spaces and stricter rules for factories. Many people hope that, in the future, children will not need masks to walk to school.
? c | Which is a main cause of air pollution in cities? | *Traffic | Rain | Trees | Bicycles | The second paragraph lists the causes. | The main causes of air pollution in big cities are traffic, factories, construction and burning rubbish or crop waste.
? c | Why is pollution often worse in winter? | *There is less wind and cold air traps it | Factories work more | People drive more | Strong winds bring more dust | The second paragraph explains. | when there is less wind and cold air traps the dirty air close to the ground.
? c | What can simple cloth masks stop, according to the text? | *Dust, but not the smallest particles | Only the smallest particles | Both dust and the smallest particles | Neither dust nor larger particles | Simple cloth masks stop dust, yet they cannot block the smallest harmful particles. | Simple cloth masks stop dust but not the smallest particles.
? c | Who is most at risk? | *Children, older people and people with asthma | Only drivers who sit in heavy traffic | Healthy adults who stay indoors | Factory owners who live outside the city | The third paragraph states that children, older people, and people with asthma are most at risk. | Children, older people and people with asthma are most at risk.
? c | Why does the text say masks alone cannot solve air pollution? | *Masks only protect individuals. | Masks do not protect anyone at all. | Special tight masks are illegal in cities. | Pollution disappears on its own in winter. | Masks only protect individuals, whereas solving the problem requires cleaner transport, green spaces, and stricter factory rules. | masks only protect individuals.

## The piano next door | HF
When I moved into my new flat, I discovered that my neighbour was a piano teacher. Every afternoon from three to seven, students came to her flat for lessons. Every evening, she practised for two more hours.

At first, I enjoyed it. The music was beautiful, and it felt like having a free concert. But after a few weeks, it became difficult. I worked from home, and the sound of beginners playing the same notes again and again made it hard to concentrate.

I didn't want to complain, because she seemed very nice. Instead, I tried to solve the problem myself. I moved my desk to the other side of the flat and bought noise-cancelling headphones. It helped a little, but not enough.

Finally, I decided to talk to her. I knocked on her door and explained the situation politely. She was very understanding. She hadn't realised that the walls were so thin. She moved her piano away from our shared wall and put a thick carpet under it. She also agreed to stop playing at nine in the evening.

Now we are good friends. Sometimes she invites me for tea, and she has even offered to teach me piano. I said I would think about it!
? c | How many hours does the neighbour practise each evening? | *Two hours | Four hours | Seven hours | Thirty minutes | After finishing afternoon lessons at seven, the neighbour practised for two more hours each evening. | she practised for two more hours.
? c | Why did the music become a problem? | *The writer worked from home and couldn't concentrate | The music was too sad | The neighbour played at three in the morning | The writer hated piano music | The second paragraph explains. | it hard to concentrate.
? c | What did the writer buy? | *Noise-cancelling headphones | A piano | Thick curtains | A new desk | The third paragraph says so. | bought noise-cancelling headphones.
? c | How did the neighbour react when the writer explained the noise problem? | *She was very understanding. | She became very angry. | She refused to move the piano. | She told the writer to wear headphones. | The neighbour was very understanding and moved her piano away from their shared wall. | She was very understanding.
? c | What has the neighbour recently offered to do for the writer? | *Teach the writer piano | Buy noise-cancelling headphones | Invite the writer's students for tea | Stop giving all afternoon lessons | Since becoming good friends, the neighbour has even offered to teach the writer piano. | she has even offered to teach me piano.

## Learning to say no | WK
Hoa has worked as an accountant for three years. She is talented and hardworking, and her colleagues like her. But last year, she felt exhausted. She often stayed at the office until nine at night and worked at weekends.

The problem was that Hoa found it impossible to say no. When colleagues asked for help, she always agreed, even when she was already busy. When her manager gave her extra tasks, she accepted them without question. She was afraid that people would think she was lazy or unfriendly.

Eventually, she made a serious mistake in an important report, because she was too tired. Her manager called her into a meeting. To Hoa's surprise, he wasn't angry. He asked her why she was working so much.

After that conversation, Hoa started to change. She learned to say things like, "I'd like to help, but I can't finish it today. Can it wait until Thursday?" She also started telling her manager when she had too much work.

At first, it felt uncomfortable. But people respected her decisions. Now Hoa leaves the office at six most days, she sleeps better and, surprisingly, she is more productive. "Saying no to some things means saying yes to doing my best work," she says.
? c | How long has Hoa worked as an accountant? | *Three years | Six months | One year | Nine years | The first paragraph says Hoa has worked as an accountant for three years. | Hoa has worked as an accountant for three years.
? c | Why did Hoa always say yes? | *She was afraid people would think she was lazy or unfriendly | She wanted more money | Her manager forced her | She had plenty of free time | The second paragraph explains. | She was afraid that people would think she was lazy or unfriendly.
? c | What happened because Hoa was too tired? | *She made a serious mistake in a report | She lost her job | She became ill | She argued with her manager | The third paragraph says so. | she made a serious mistake in an important report
? c | How did Hoa's manager feel when he called her into a meeting? | *He wasn't angry. | He was very angry. | He was upset with her teamwork. | He was too busy to talk. | To Hoa's surprise, her manager was not angry and asked why she was working so much. | he wasn't angry.
? c | How has learning to say no affected Hoa's work? | *She is now more productive. | She stays at the office until nine. | She sleeps worse than before. | Her colleagues no longer respect her. | After learning to say no, Hoa leaves earlier, sleeps better, and is more productive. | she is more productive.

## The ferry to Cat Ba | TP
Cat Ba is the largest island in Ha Long Bay. There is no bridge, so most visitors arrive by ferry. Last summer, I took the ferry for the first time with my family.

We drove from Hai Phong to the ferry port early in the morning. The ferry left every hour, but in summer there were long queues of cars and motorbikes. We waited for almost two hours before we could get on.

The journey itself was short, only about twenty minutes, but it was beautiful. The water was green and calm, and huge limestone rocks rose from the sea. Small fishing boats moved slowly between the islands. My little sister counted the rocks, but she stopped after fifty.

On the ferry, there were people selling snacks and drinks. Many passengers stood at the side to take photos. The wind was strong, and my father's hat flew into the sea!

When we arrived on the island, we drove along a winding road through the forest to the main town. The view of the bay from the road was amazing.

Next time, we plan to take the ferry on a weekday, when it is less crowded, or arrive very early in the morning.
? c | Why do most visitors arrive by ferry? | *There is no bridge | The ferry is free | It is faster than driving | Cars are banned on the island | The first paragraph explains. | There is no bridge, so most visitors arrive by ferry.
? c | How long did the family wait for the ferry? | *Almost two hours | About twenty minutes | Just fifteen minutes | More than five hours | Because of long summer queues, the family waited almost two hours to get on the ferry. | We waited for almost two hours
? c | How long was the ferry journey? | *About twenty minutes | About two hours | About an hour | About forty minutes | The third paragraph says so. | The journey itself was short, only about twenty minutes
? c | What happened to the father's hat during the ferry crossing? | *It flew into the sea. | It fell onto a fishing boat. | It got lost in the forest. | It was left on the winding road. | Because the wind was strong on the ferry, the father's hat flew into the sea. | my father's hat flew into the sea!
? c | When does the family plan to take the ferry next time? | *On a weekday or very early in the morning | At the weekend in the afternoon | Only during busy summer afternoons | At noon when queues are longest | Next time, they plan to take the ferry on a weekday or very early in the morning. | we plan to take the ferry on a weekday

## The lost wallet | DL
Last Friday, I found a wallet on the pavement outside my office. Inside there was some money, a bank card, an ID card and a photo of a little girl.

My first thought was to give it to the police. But the police station was far away, and I was in a hurry. Then I noticed a business card in the wallet with a phone number. I decided to call.

A man answered. His name was Mr. Binh, and he sounded very worried. He had lost the wallet that morning and had already cancelled his bank card. When I told him I had found it, he was so happy that he could hardly speak.

We met an hour later in a café near my office. He checked the wallet, and everything was there. He tried to give me some money as a reward, but I refused. Instead, he insisted on paying for my coffee.

He told me that the photo was of his daughter, who had died two years before. It was the only copy he had. "The money doesn't matter," he said. "But this photo means everything to me."

I went back to work feeling very glad that I had made that phone call.
? c | Where did the writer find the wallet? | *On the pavement outside the office | In a café | On a bus | In a park | The first paragraph says so. | I found a wallet on the pavement outside my office.
? c | How did the writer contact the owner? | *By calling the number on a business card | Through the police | Through social media | Through his bank | The second paragraph explains. | I noticed a business card in the wallet with a phone number. I decided to call.
? c | What had Mr. Binh already done before the writer called him? | *Cancelled his bank card | Called the police station | Replaced his ID card | Bought a coffee for the writer | Mr. Binh had lost his wallet that morning and had already cancelled his bank card. | had already cancelled his bank card.
? c | What did Mr. Binh pay for? | *The writer's coffee | A replacement bank card | A new business card | The writer's taxi ride | After the writer refused a money reward, Mr. Binh insisted on paying for the writer's coffee. | he insisted on paying for my coffee.
? c | How did the writer respond when Mr. Binh tried to give a money reward? | *The writer refused it. | The writer accepted it. | The writer asked for a bigger reward. | The writer handed it to the police. | The writer refused the money reward and let Mr. Binh pay for coffee instead. | I refused.

## Bees on the roof | AN
On the roof of a tall office building in the city centre, there are five beehives. They belong to a company that started keeping bees three years ago to help the environment.

Bees are very important. They pollinate many of the fruits and vegetables we eat. But in many countries, bee numbers are falling because of pesticides, disease and the loss of flowers.

At first, some employees were afraid of being stung. The company invited a professional beekeeper to give a talk. He explained that bees are usually calm if people move slowly and don't disturb them. He also showed how to take care of the hives safely.

Now about fifteen employees are volunteer beekeepers. Wearing special suits, they check the hives every two weeks. City bees find flowers in parks, gardens and balconies, and they produce more honey than many people expect.

Last year, the bees produced about sixty kilos of honey. The company gives jars of it to employees and visitors. Each jar has a label explaining the importance of bees.

Other companies in the city are now interested in the idea. The beekeeper says it is a small action, but if many buildings did the same, it could make a real difference.
? c | How many beehives are on the roof? | *Five | Three | Fifteen | Sixty | The company keeps five beehives on the roof of its office building. | there are five beehives.
? c | Why are bee numbers falling? | *Pesticides, disease and the loss of flowers | Too many beekeepers | Cold weather | Too many city parks | The second paragraph explains. | because of pesticides, disease and the loss of flowers.
? c | Why did the company invite a professional beekeeper? | *Some employees were afraid of being stung | To sell honey | To build the hives | To move the hives away | The third paragraph explains. | some employees were afraid of being stung.
? c | About how much honey did the bees produce last year? | *About sixty kilos | About five kilos | About fifteen kilos | Over six hundred kilos | Last year, the rooftop bees produced about sixty kilos of honey. | the bees produced about sixty kilos of honey.
? c | What does the company do with the jars of honey? | *Gives them to employees and visitors | Sells them to make a profit | Sends them to city parks | Uses them to feed the bees | Instead of selling the honey, the company gives jars of it to employees and visitors. | The company gives jars of it to employees and visitors.

## Running up a mountain | HS
Last October, Duy ran his first mountain marathon: forty-two kilometres up and down mountain paths in the north of Viet Nam. It was the hardest thing he had ever done.

Duy started running three years ago to lose weight. At first, he ran short distances in the park. Then he joined a running club, where he heard about mountain races. He was excited but also nervous.

He trained for six months. Three times a week he ran in the city, and every weekend he drove two hours to the hills to practise running uphill and downhill. Running downhill was more difficult than he expected, because it is easy to fall.

On race day, the weather was cold and foggy. The race started at five in the morning, and the first part was a steep climb. In some places, runners had to use their hands. Duy's legs hurt badly after thirty kilometres, and he walked for a while. But other runners encouraged him.

He finished in nine hours and twenty minutes. He wasn't fast, but he wasn't last either. "At the finish line, I cried," he says. "I never thought I could do it." He is already planning his next race.
? c | How long was the race? | *Forty-two kilometres | Six kilometres | Thirty kilometres | Nine kilometres | Duy's first mountain marathon was forty-two kilometres long. | forty-two kilometres up and down mountain paths
? c | Why did Duy start running? | *To lose weight | To win prizes | To join his friends | To raise charity money | The second paragraph explains. | Duy started running three years ago to lose weight.
? c | What was more difficult than expected in training? | *Running downhill | Running in the city | Running at night | Running uphill | The third paragraph says so. | Running downhill was more difficult than he expected
? c | What was the weather like on race day? | *Cold and foggy | Hot and sunny | Warm and dry | Calm and bright | On race day, Duy ran in cold and foggy weather. | the weather was cold and foggy.
? c | What is Duy already doing after finishing the mountain marathon? | *Planning his next race | Selling his running shoes | Leaving his running club | Stopping mountain training | Despite how hard the marathon was, Duy is already planning his next race. | He is already planning his next race.

## Talking to a friend in Brazil | CO
A year ago, I joined a language exchange website. I wanted to practise English, and I was matched with Lucas, a university student in Brazil who wanted to practise English too and was interested in Vietnamese culture.

We decided to have a video call every Sunday. Because of the time difference, it is nine in the evening for me and eleven in the morning for him. We speak only English, and we correct each other's mistakes gently.

At first, our conversations were short and a little awkward. We talked about simple topics, like our families and our studies. But soon we found many things in common. We both love football, cooking and old films.

We have learned a lot about each other's countries. Lucas told me about the carnival in Rio, and I told him about Tet. He was amazed that people clean their houses completely before the new year. Once, we both cooked a dish from each other's country during our call. My Brazilian bean stew was not very good, but his spring rolls were worse!

My English has improved a lot, especially my listening and speaking. More importantly, I have a real friend on the other side of the world. We are planning to meet in person one day.
? c | Why did the writer join the website? | *To practise English | To find a job | To learn Portuguese | To teach Vietnamese | The first paragraph says so. | I wanted to practise English
? c | What time is the call for the writer? | *Nine in the evening | Eleven in the morning | Nine in the morning | Eleven in the evening | Because of the time difference, the Sunday video call is at nine in the evening for the writer. | it is nine in the evening for me
? c | What do the writer and Lucas have in common? | *Football, cooking and old films | Music and dancing | Mountain climbing | Swimming and cycling | The third paragraph says so. | We both love football, cooking and old films.
? c | How did the writer's Brazilian bean stew turn out? | *It was not very good. | It was really excellent. | It was worse than his spring rolls. | It was a total success. | The writer admits that their Brazilian bean stew was not very good. | My Brazilian bean stew was not very good
? c | What do the writer and Lucas plan to do in the future? | *Meet in person one day | Stop having Sunday video calls | Study together in Brazil now | Open a Vietnamese restaurant | After becoming real friends through weekly calls, they plan to meet in person one day. | We are planning to meet in person one day.

## A new bus line | TP
Last month, the city opened a new bus line that connects the airport with the city centre. Before, travellers had to take a taxi or a slow local bus with many stops.

The new buses are modern and air-conditioned, with space for large suitcases. There is free Wi-Fi and USB chargers at every seat. Announcements are made in Vietnamese and English, which is helpful for foreign visitors.

The bus runs every fifteen minutes from five in the morning until midnight. The journey takes about forty minutes, depending on traffic. A ticket costs one dollar, which is much cheaper than a taxi.

In the first month, more than one hundred thousand passengers used the new line. Many of them are airport workers who live in the city. "Before, I spent a lot of money on motorbike taxis," says Linh, who works at a café in the airport. "Now I save almost a hundred dollars a month."

Some passengers have complained that the bus gets very crowded at busy times. The city says it will add more buses next year. It is also planning a special lane, so that the buses don't get stuck in traffic.
? c | What does the new bus line connect? | *The airport and the city centre | Two universities | The city and the beach | Two train stations | The first paragraph says so. | connects the airport with the city centre.
? c | How often does the bus run? | *Every fifteen minutes | Every hour | Every five minutes | Every thirty minutes | The third paragraph says so. | The bus runs every fifteen minutes
? c | How much does a ticket cost? | *One dollar | Fifteen dollars | Forty dollars | One hundred dollars | A ticket on the new airport bus costs one dollar, which is much cheaper than a taxi. | A ticket costs one dollar
? c | About how much money does Linh save each month by taking the new bus? | *Almost a hundred dollars | Only fifteen dollars | About forty dollars | More than a thousand dollars | Linh says taking the new bus instead of motorbike taxis saves her almost a hundred dollars a month. | Now I save almost a hundred dollars a month.
? c | What complaint have some passengers made about the new bus? | *It gets very crowded at busy times. | It stops at too many local stops. | It lacks air conditioning and Wi-Fi. | It does not have space for suitcases. | Some passengers have complained that the bus becomes very crowded during busy times. | the bus gets very crowded at busy times.
"""

PASSAGES["B2"] = """
## The four-day week experiment | WK
For more than a century, the five-day working week has been the norm in most countries. Recently, however, a growing number of companies have experimented with a four-day week, without reducing salaries.

The idea is not simply to give employees an extra day off. Supporters argue that people are more productive when they are well rested, and that much of a typical working week is lost to unnecessary meetings and distractions. In one large trial involving dozens of companies, most firms reported that productivity stayed the same or even improved. Employees reported less stress, better sleep and more time for their families.

The results were not positive everywhere. Businesses that need staff available every day, such as hospitals and shops, found the system harder to organise. Some employees also felt they had to work more intensely to finish their tasks in four days, which created a different kind of pressure.

There are also questions about whether the early results will last. In a trial, people know they are being observed, and they may work harder than usual. Critics argue that only long-term studies will show the real effects.

Nevertheless, after the trials ended, the majority of participating companies decided to keep the four-day week. For many managers, the main benefit was unexpected: it became much easier to attract and keep talented staff.
? c | What do supporters of the four-day week argue? | *Well-rested people are more productive | People should earn less | Meetings are essential | Working longer reduces employee stress | The second paragraph explains. | people are more productive when they are well rested
? c | Which businesses found the system harder to organise? | *Those that need staff every day, like hospitals and shops | Small offices | Technology companies | Accounting firms | The third paragraph explains. | Businesses that need staff available every day, such as hospitals and shops
? c | What difficulty did some employees feel when fitting their work into four days? | *They had to work more intensely. | They had their salaries reduced. | They got less sleep every night. | They lost time with their family. | Some employees felt pressured because they had to work more intensely to complete all their tasks in four days. | Some employees also felt they had to work more intensely
? c | According to critics, what will show the real effects? | *Long-term studies | Short-term trials | Early trial results | Brief observation periods | Critics doubt early trial results because observed workers may try harder than usual, so only long-term studies will show the real effects. | Critics argue that only long-term studies will show the real effects.
? c | What unexpected benefit did many managers notice? | *It became easier to attract and keep staff | Profits doubled | Offices became cheaper | Training became unnecessary | The last paragraph explains. | it became much easier to attract and keep talented staff.

## Why we put things off | HE
Almost everyone has delayed an important task, scrolling through their phone instead of writing a report or cleaning the house. Procrastination is often seen as a sign of laziness or poor time management, but psychologists increasingly see it differently.

According to recent research, procrastination is mainly an emotional problem. We avoid tasks that make us feel bored, anxious, confused or afraid of failure. Doing something more pleasant, like watching videos, gives us immediate relief. The problem is that the relief is temporary, and the stress returns, often stronger, as the deadline approaches.

This explains why simply making a better schedule often doesn't work. If the real cause is fear of doing the task badly, a detailed plan doesn't address that feeling. Instead, experts recommend strategies that reduce the emotional barrier. One is to make the first step very small: rather than "write the essay", the goal becomes "write the first sentence". Once people start, the task usually feels less unpleasant than they imagined.

Another strategy is self-compassion. Studies have found that students who forgave themselves for procrastinating on one exam were less likely to procrastinate before the next one. Being hard on yourself, it seems, only increases the negative feelings that caused the delay in the first place.

Finally, removing temptations helps. Putting your phone in another room is a simple but surprisingly effective way to protect your attention.
? c | How do psychologists increasingly see procrastination? | *Mainly as an emotional problem | As laziness | As a lack of intelligence | As a memory problem | The second paragraph explains. | procrastination is mainly an emotional problem.
? c | Why doesn't a better schedule often work? | *It doesn't address the feeling behind the delay | Schedules are too long | People lose their schedules | Schedules leave no time for rest | The third paragraph explains. | a detailed plan doesn't address that feeling.
? c | What first step do experts suggest instead of "write the essay"? | *Write the first sentence | Make a better schedule | Watch a short video | Write a detailed plan | Experts suggest reducing the emotional barrier by shrinking the first step to something tiny, like writing the first sentence. | the goal becomes "write the first sentence".
? c | How did students who forgave themselves for procrastinating behave before the next exam? | *They were less likely to procrastinate. | They were more likely to put work off. | They became much harder on themselves. | They felt far stronger anxiety overall. | Studies showed that self-compassion lowered negative emotions, making forgiving students less likely to delay before their next exam. | were less likely to procrastinate before the next one.
? c | What does the text suggest doing with your phone to protect your attention? | *Putting it in another room | Keeping it next to your notes | Using it to watch short videos | Scrolling through it before starting | Placing your phone in a different room removes temptation and helps protect your focus. | Putting your phone in another room is a simple but surprisingly effective way

## Why cities are getting hotter | EN
On a summer afternoon, the centre of a large city can be several degrees hotter than the countryside around it. This is known as the urban heat island effect, and it is becoming a serious problem as cities grow and the climate warms.

The main reason is the materials cities are built from. Concrete, asphalt and dark roofs absorb the sun's heat during the day and release it slowly at night. As a result, cities stay warm even after sunset, giving people little chance to cool down. Heat from air conditioners, cars and factories adds to the problem. Ironically, the more people use air conditioning, the hotter the streets outside become.

The consequences can be serious. High temperatures increase the risk of heatstroke, especially among older people and outdoor workers. They also raise electricity use and can make air pollution worse.

Fortunately, there are solutions. Trees are among the most effective, because they provide shade and release water vapour that cools the air. Some cities have started planting thousands of trees along streets. Others encourage green roofs, which are covered with plants, or paint roofs white to reflect sunlight. Parks, lakes and fountains can also create cooler areas within the city.

Experts say these measures work best when they are combined and planned carefully. A single park helps its neighbourhood, but a network of green spaces connected across the city can lower temperatures far more widely.
? c | What is the urban heat island effect? | *City centres being hotter than the surrounding countryside | Islands near cities becoming hotter | Hot weather on islands | Countryside areas being hotter than cities | The first paragraph explains. | the centre of a large city can be several degrees hotter than the countryside around it.
? c | Why do cities stay warm after sunset? | *Concrete and asphalt release heat slowly at night | There are more people at night | Factories work at night | White roofs absorb extra sunlight | The second paragraph explains. | absorb the sun's heat during the day and release it slowly at night.
? c | What happens to city streets outside when people use more air conditioning? | *The streets outside become hotter. | The streets outside cool down fast. | Air pollution in streets disappears. | Outside temperatures stay unchanged. | Air conditioners release heat outdoors, so greater use actually warms up the streets outside. | the more people use air conditioning, the hotter the streets outside become.
? c | Which two groups face a higher risk of heatstroke? | *Older people and outdoor workers | Young office staff and students | Indoor shop workers and drivers | Healthy teenagers and clerks | The third paragraph specifically names older people and outdoor workers as being at greater risk of heatstroke. | especially among older people and outdoor workers.
? c | According to experts, when do the measures work best? | *When they are combined and planned carefully | When they are cheap | When they are used in one park | When they are used separately | The last paragraph explains. | these measures work best when they are combined and planned carefully.

## Too many visitors in the hills | TR
Ten years ago, a small mountain village in northern Viet Nam received only a few hundred visitors a year. Then photos of its rice terraces went viral on social media. Today, more than two hundred thousand tourists arrive every year.

At first, the change brought clear benefits. Families opened homestays, young people found jobs as guides, and farmers sold local products to visitors. For the first time, many families could afford to send their children to university in the city.

But the rapid growth also created problems. New hotels were built quickly, sometimes without permission, and some of them block the famous views. The village's water supply struggles to meet demand in the high season, and rubbish collection has not kept pace with the number of visitors. Some residents complain that traditional festivals have become performances for tourists rather than community events.

There are also economic tensions. Investors from the city now own many of the largest hotels, so a significant share of the profits leaves the village. Land prices have risen so much that young local couples can no longer afford to build a house.

The local government is now trying to find a balance. It has stopped issuing permits for large hotels and introduced a small entrance fee, which pays for rubbish collection. Some residents believe these steps came too late, but others hope the village can still protect what made it special in the first place.
? c | How many tourists visit the village every year now? | *More than two hundred thousand | Only a few hundred visitors | About twenty thousand tourists | Fewer than two thousand guests | After photos of the rice terraces went viral, annual visitor numbers rose from a few hundred to over two hundred thousand. | more than two hundred thousand tourists arrive every year.
? c | Which benefit of tourism is mentioned? | *Families could send their children to university | The roads became quieter | Land became cheaper | The water supply improved | The second paragraph explains. | many families could afford to send their children to university in the city.
? c | What does the text say about permission for building the new hotels? | *Some were built without permission. | All of them had official approval. | None of them received any permits. | Building hotels was banned recently. | Rapid tourism growth led to new hotels going up quickly, and some were constructed without official permission. | sometimes without permission
? c | Why does a significant share of the profits leave the village? | *Investors from the city own many large hotels | Tourists pay online | Taxes are very high | Visitors bring everything from home | The fourth paragraph explains. | Investors from the city now own many of the largest hotels
? c | What does the entrance fee pay for? | *Rubbish collection | New hotels | Guides' salaries | Road repairs | The last paragraph says so. | introduced a small entrance fee, which pays for rubbish collection.

## The promise and limits of online learning | ED
When online courses first became popular, some people predicted that they would replace traditional universities. Anyone with an internet connection could watch lectures by world-class professors, often for free. Education, it seemed, was about to become available to everyone.

The reality has been more complicated. Millions of people have signed up for online courses, but completion rates are often very low. In many free courses, fewer than one in ten students finish. Researchers have found that the students who succeed are usually those who already have good study habits and a university degree. In other words, online learning has often helped the people who needed help least.

One reason is motivation. In a classroom, teachers notice when students fall behind, and classmates create a sense of commitment. Alone in front of a screen, it is easy to postpone a lesson until it is forgotten. Many learners also miss the discussions and personal feedback that make learning meaningful.

However, online learning has clear strengths. It allows people to study while working or caring for family, and to repeat difficult parts of a lecture as many times as necessary. For learners in remote areas, it may be the only option.

Many educators now believe the best approach combines both worlds. In "blended" courses, students watch short videos at home and use class time for discussion, problem-solving and group work. Early studies suggest this combination produces better results than either method alone.
? c | What did some people predict about online courses? | *They would replace traditional universities | They would be very expensive | They would disappear quickly | They would require classroom attendance | The first paragraph explains. | some people predicted that they would replace traditional universities.
? c | In many free courses, how many students finish? | *Fewer than one in ten | About half of the class | More than nine in ten | Nearly all who sign up | Although millions enrol in free online courses, completion rates remain very low, with under one in ten finishing. | fewer than one in ten students finish.
? c | Who usually succeeds in online courses? | *People who already have good study habits and a degree | Young children | People with no previous education | Students who dislike studying alone | The second paragraph explains. | the students who succeed are usually those who already have good study habits and a university degree.
? c | What does the text say about the value of online learning? | *Online learning has clear strengths. | Online learning offers no advantages. | Online learning never helps remote learners. | Online learning prevents repeating lectures. | The fourth paragraph points out that online learning has clear strengths, such as flexible scheduling and helping remote learners. | online learning has clear strengths.
? c | What happens in blended courses? | *Students watch videos at home and discuss in class | Students only study online | Classes are only lectures | Students learn without any videos | The last paragraph explains. | students watch short videos at home and use class time for discussion

## Sharing instead of owning | MS
Why buy a drill you will use for ten minutes a year, when you could borrow one from a neighbour? This simple idea is at the heart of the sharing economy, a system in which people share or rent things instead of owning them.

The sharing economy has grown rapidly thanks to smartphones and apps. Today, people rent spare rooms to tourists, share car rides with strangers and borrow everything from tools to evening dresses. Supporters say this makes better use of resources. A car, for example, is parked for most of the day; sharing it means fewer cars are needed overall.

There are also financial benefits. Owners can earn extra income from things they rarely use, and users save money. For young people in expensive cities, sharing can make life more affordable.

However, the sharing economy has its critics. In many popular cities, renting apartments to tourists has reduced the number of homes available for local residents and pushed up rents. Some people who work for ride-sharing or delivery apps say they have few rights, unstable incomes and no protection if they are injured or ill.

Governments are now trying to update their laws. Some cities limit how many nights a year an apartment can be rented to tourists. Others require platforms to provide insurance for workers. The challenge is to keep the benefits of sharing while protecting communities and workers from its negative effects.
? c | What is the sharing economy? | *A system where people share or rent things instead of owning them | A type of bank | Free public services | A law banning private ownership | The first paragraph explains. | a system in which people share or rent things instead of owning them.
? c | What has helped the sharing economy grow? | *Smartphones and apps | Lower taxes | Bigger houses | Government cash grants | The second paragraph says so. | The sharing economy has grown rapidly thanks to smartphones and apps.
? c | According to critics, how has renting apartments to tourists affected local rents? | *It has pushed rents up. | It has lowered local rents. | It has kept rents unchanged. | It has ended rental shortages. | Critics say tourist apartment rentals shrink the supply of local homes and drive rents higher. | pushed up rents.
? c | What do some cities limit? | *How many nights a year an apartment can be rented to tourists | How much insurance platforms may provide for delivery workers | How many homes local residents may rent in popular cities | How many rights delivery and ride-sharing workers can have | To protect local housing, some city governments restrict the number of nights per year an apartment can be rented to tourists. | Some cities limit how many nights a year an apartment can be rented to tourists.
? c | What is the challenge for governments? | *Keeping the benefits while protecting communities and workers | Banning sharing apps | Making sharing compulsory | Removing all protections for workers | The last paragraph explains. | The challenge is to keep the benefits of sharing while protecting communities and workers

## Can young people spot fake news? | TE
Young people are often called "digital natives" because they grew up with the internet. Many adults assume this means they are good at judging online information. However, studies suggest otherwise.

In one well-known study, researchers asked thousands of secondary school and university students to evaluate online content. The results were worrying. Many students could not tell the difference between a news article and an advertisement labelled "sponsored content". Others trusted a photo shared on social media without asking where it came from or whether it had been edited.

The problem is not a lack of intelligence. Most students were never taught how to check information. Schools often teach students to look at whether a website looks professional, but fake sites can look very professional. Professional fact-checkers use a different approach. Instead of reading a single website carefully from top to bottom, they quickly open new tabs to see what other reliable sources say about it. This technique, called lateral reading, is fast and much more effective.

Some countries have started teaching media literacy from primary school. Students learn to ask simple questions: Who created this? What is their purpose? What evidence do they provide? What do other sources say?

Experts emphasise that the goal is not to make young people distrust everything. A healthy approach involves curiosity and careful checking, not cynicism. In a world full of information, knowing how to find reliable sources is an essential skill.
? c | What do many adults assume about young people? | *They are good at judging online information | They don't use the internet | They prefer newspapers | They avoid social media completely | The first paragraph explains. | Many adults assume this means they are good at judging online information.
? c | What could many students not tell apart? | *A news article and an advertisement | Two languages | Photos and videos | Books and magazines | The second paragraph explains. | Many students could not tell the difference between a news article and an advertisement
? c | What is the fact-checkers' technique called? | *Lateral reading | Top-to-bottom reading | Sponsored labelling | Media cynicism | The third paragraph names this approach "lateral reading", where fact-checkers open new tabs to check other reliable sources. | This technique, called lateral reading, is fast and much more effective.
? c | What does the text state about the cause of students' difficulty with online information? | *It is not caused by a lack of intelligence. | It happens because students lack intelligence. | It proves digital natives distrust everything. | It occurs because fake websites look amateur. | The third paragraph states that students struggle not from low intelligence, but because they were never taught how to check sources. | The problem is not a lack of intelligence.
? c | What is the goal of media literacy, according to experts? | *Curiosity and careful checking, not cynicism | Distrusting everything | Avoiding the internet | Trusting everything online | The last paragraph explains. | A healthy approach involves curiosity and careful checking, not cynicism.

## Bringing a river back to life | EN
For decades, the river that runs through the centre of the city was hidden. In the 1970s, it was covered with concrete to make room for a busy road. Below the traffic, the river became a dark, polluted channel, and most residents forgot it existed.

Fifteen years ago, the city made a bold decision: to remove the road and uncover the river. Many people opposed the plan. Business owners feared that traffic would become chaotic, and some residents thought the project was a waste of money.

The work took three years. Engineers removed the concrete, cleaned the riverbed and built new walls. They also planted trees and created walking paths along both sides. To manage traffic, the city improved bus services and built new roads further away.

The results surprised even the project's supporters. Within a few years, fish and birds returned to the river. In summer, the area around the river is several degrees cooler than nearby streets. The paths became a popular place for walking, jogging and relaxing, and property values along the river increased.

Not everything was positive. Some small shops lost customers during the construction and were forced to close, and rising property prices have made the area more expensive for older residents. Nevertheless, the project is now seen as a model for other cities. It shows that urban planning can reverse past decisions and give nature a place in the heart of a city.
? c | When was the river covered with concrete? | *In the 1970s | Fifteen years ago | Three years ago | In the 1950s | The first paragraph states that the river was covered with concrete in the 1970s to build a busy road. | In the 1970s, it was covered with concrete
? c | Why did business owners oppose the plan? | *They feared traffic would become chaotic | They wanted a bigger road | They disliked trees | They thought the river was dangerous | The second paragraph explains. | Business owners feared that traffic would become chaotic
? c | How long did the work take? | *Three years | Fifteen years | One year | Six months | The third paragraph says so. | The work took three years.
? c | How does the summer temperature around the uncovered river compare with nearby streets? | *It is several degrees cooler. | It is several degrees warmer. | It is exactly the same temperature. | It is cooler only during construction. | After the river was uncovered and trees were planted, the surrounding area became several degrees cooler in summer than nearby streets. | the area around the river is several degrees cooler than nearby streets.
? c | Which negative effect is mentioned? | *Rising property prices make the area more expensive for older residents | More pollution | Fewer tourists | Worse bus services | The last paragraph explains. | rising property prices have made the area more expensive for older residents.

## The return of board games | HS
In an age of smartphones and online games, you might expect board games to be disappearing. In fact, the opposite is true. Over the past decade, sales of board games have grown significantly, and board game cafés have opened in cities around the world.

What explains this revival? One reason is the desire for real social contact. After spending hours looking at screens for work and entertainment, many people want an activity that brings them face to face with friends. Board games require players to sit together, talk, laugh and sometimes argue.

Another reason is that modern board games are very different from the classic games many people remember. Today's games often involve strategy, cooperation and storytelling. In some popular games, players work together against the game itself, which appeals to people who dislike direct competition.

The internet has also helped, rather than harmed, the hobby. Game designers raise money through crowdfunding websites, and online videos explain the rules of complex games, making them easier to learn.

Board game cafés have become popular meeting places. For a small fee, customers can choose from hundreds of games, and staff help explain the rules. Some cafés host regular events for beginners, and others are used by teachers and psychologists, who believe games can develop skills such as planning, patience and communication.

For many fans, the appeal is simple. "A board game is a reason to spend an evening together without phones," says one café owner.
? c | What has happened to board game sales over the past decade? | *They have grown significantly | They have fallen | They have stayed the same | They have disappeared completely | The first paragraph says so. | sales of board games have grown significantly
? c | What is one reason for the revival? | *The desire for real social contact | Cheaper prices | Better television | Fewer online games | The second paragraph explains. | One reason is the desire for real social contact.
? c | How do players interact in some popular modern board games? | *They work together against the game. | They always compete directly one-on-one. | They play alone on separate phones. | They avoid any strategy or storytelling. | The third paragraph explains that some modern cooperative board games let players team up against the game itself. | players work together against the game itself
? c | How do game designers raise money? | *Through crowdfunding websites | Through café entry fees | Through smartphone game apps | Without using the internet | The fourth paragraph says the internet supports the hobby by letting designers fund games via crowdfunding websites. | Game designers raise money through crowdfunding websites
? c | How has the internet affected the board game hobby, according to the text? | *It has helped the hobby grow. | It has badly harmed the hobby. | It has made games disappear. | It has had no effect on games. | Rather than harming board games, the internet has helped the hobby through crowdfunding and rule-explaining videos. | The internet has also helped, rather than harmed, the hobby.

## Why languages disappear | CO
There are about seven thousand languages in the world today, but linguists believe that around half of them could disappear by the end of this century. On average, a language dies every few weeks, when its last fluent speaker passes away.

Languages rarely disappear suddenly. Usually, the process takes several generations. It often begins when a community comes into contact with a more powerful language used in schools, government and business. Parents may decide that their children will have better opportunities if they speak the dominant language. Over time, young people use the traditional language less and less, until only older people speak it.

Why does this matter? Each language contains unique knowledge: words for local plants and animals, traditional medicine, stories and ways of seeing the world. When a language disappears, much of this knowledge is lost with it. For the communities themselves, losing their language can also mean losing an important part of their identity.

Fortunately, some endangered languages are being revived. In New Zealand, the Maori language was in serious decline in the twentieth century. Communities created "language nests", preschools where young children are surrounded by Maori-speaking elders. Today, the number of speakers is growing.

Technology also offers new possibilities. Linguists record speakers and create online dictionaries, and some communities use social media and apps to teach their languages to young people. Experts agree, however, that the key to survival is simple: children must grow up speaking the language at home.
? c | About how many languages are there in the world today? | *About seven thousand | Around seventy thousand | About seven hundred | Fewer than one hundred | The first paragraph states that roughly seven thousand languages exist in the world today. | There are about seven thousand languages in the world today
? c | How does the process of language loss often begin? | *A community comes into contact with a more powerful language | A government bans the language | Speakers forget words | Written dictionaries are destroyed | The second paragraph explains. | It often begins when a community comes into contact with a more powerful language
? c | What is lost when a language disappears? | *Unique knowledge and part of a community's identity | Only some songs | Nothing important | Only a few greetings | The third paragraph explains. | Each language contains unique knowledge
? c | What is happening to the number of Maori speakers today? | *It is growing. | It is still falling. | It has reached zero. | It has stayed the same. | Thanks to community "language nests" where elders surround children with Maori, the number of speakers is now rising. | Today, the number of speakers is growing.
? c | According to experts, what is the key to a language's survival? | *Children growing up speaking it at home | Online dictionaries | Government money | Printed grammar books | The last paragraph says so. | children must grow up speaking the language at home.

## The psychology of shopping | SH
When you walk into a supermarket, almost nothing is there by accident. Shops use psychology carefully to encourage customers to spend more.

Consider the layout. Essential products, such as milk and bread, are often placed at the back of the store, so customers have to walk past many other products to reach them. Along the way, they often pick up items they did not plan to buy. The most profitable products are usually placed at eye level, while cheaper brands are on the lowest shelves.

Prices are also designed to influence us. A price of $9.99 feels significantly cheaper than $10, even though the difference is tiny, because we tend to read the first number. Offers such as "buy two, get one free" encourage people to buy more than they need, and much of the extra food is later thrown away.

Even the atmosphere matters. Studies have shown that slow music makes customers walk more slowly and spend more time in the store. The smell of freshly baked bread can make people feel hungry, and hungry customers buy more.

Online shops use their own techniques. Messages like "only two left in stock" create a sense of urgency, and recommendations based on previous purchases encourage further spending.

Knowing these tricks can help consumers make better decisions. Experts recommend making a shopping list, never shopping when hungry and asking yourself whether you would buy a product if it were not on special offer.
? c | Why are milk and bread often at the back of the store? | *So customers walk past many other products | Because they need cold air | Because they are cheap | Because they are rarely bought | The second paragraph explains. | so customers have to walk past many other products to reach them.
? c | Why does $9.99 feel cheaper than $10? | *We tend to read the first number | It is much cheaper | Shops say so | We read only the last number | The third paragraph explains. | because we tend to read the first number.
? c | What effect does slow music have? | *Customers walk more slowly and spend more time in the store. | Customers feel hungry and buy freshly baked bread straight away. | Customers leave the shop faster without making extra purchases. | Customers focus only on essential items at the back of the shop. | Studies in the fourth paragraph show that slow background music makes shoppers move more slowly and stay in the shop longer. | slow music makes customers walk more slowly and spend more time in the store.
? c | Why do online shops show messages like "only two left in stock"? | *To create a sense of urgency | To help shoppers save money | To reduce wasted food at home | To discourage further spending | Online retailers use low-stock warnings to create urgency and push customers into buying sooner. | create a sense of urgency
? c | What do experts recommend? | *Never shopping when hungry | Shopping only online | Buying everything on offer | Shopping without a list | The last paragraph says so. | never shopping when hungry

## Eating more plants | FD
In many countries, more people are choosing to eat less meat. Some have become vegetarians or vegans, while others simply try to have several meat-free days a week. Supermarkets now offer a wide range of plant-based products, from burgers made of beans to milk made from oats.

People change their diets for different reasons. Some are concerned about animal welfare. Others are motivated by health. Research suggests that diets rich in vegetables, fruit, beans and whole grains are linked to lower risks of heart disease and some types of cancer.

The environment is another major reason. Producing meat, especially beef, requires large amounts of land and water and produces significant greenhouse gas emissions. According to many studies, reducing meat consumption is one of the most effective ways an individual can lower their environmental impact.

However, plant-based diets are not automatically healthy. Many processed vegan products contain high levels of salt, sugar and fat. People who stop eating meat also need to make sure they get enough protein, iron and vitamin B12, which is mainly found in animal products. A doctor or nutritionist can help plan a balanced diet.

Cultural traditions also play a role. In many countries, meat is central to celebrations and family meals, and changing these habits can be difficult.

Experts suggest that small steps are often more realistic than dramatic changes. Trying one vegetarian dinner a week, or replacing half of the meat in a recipe with beans, can make a real difference over time.
? c | What do some people do without becoming vegetarian? | *Have several meat-free days a week | Eat only fish | Stop eating vegetables | Eat meat at every meal | The first paragraph explains. | others simply try to have several meat-free days a week.
? c | Which meat requires the most resources, according to the text? | *Beef | Chicken | Fish | Pork | The third paragraph mentions it. | especially beef
? c | What does the text say about the healthiness of plant-based diets? | *They are not automatically healthy. | They are always completely healthy. | They never have much salt or sugar. | They supply plenty of vitamin B12. | The fourth paragraph notes that plant-based diets are not automatically healthy because processed vegan foods can contain lots of salt, sugar and fat. | plant-based diets are not automatically healthy.
? c | Which vitamin is mainly found in animal products? | *Vitamin B12 | Vitamin C | Vitamin E | Vitamin K | The fourth paragraph mentions that people avoiding meat must ensure they get enough vitamin B12, which comes mainly from animal foods. | vitamin B12, which is mainly found in animal products.
? c | What do experts suggest? | *Small steps are more realistic | Changing everything at once | Avoiding all processed food | Skipping meals twice a week | The last paragraph explains. | small steps are often more realistic than dramatic changes.

## Working in the gig economy | WK
Ten years ago, few people had heard the term "gig economy". Today, millions of people earn money through short-term jobs found on apps: delivering food, driving passengers, cleaning homes or designing websites for clients they never meet.

For many workers, the main attraction is flexibility. They can choose when and how much to work. Students fit shifts around their classes, parents work while children are at school, and some people use gig work to earn extra money alongside a full-time job.

However, flexibility has a price. Gig workers are usually classified as independent contractors rather than employees. This means they typically do not receive sick pay, holiday pay or pension contributions. Their income can change from week to week, depending on demand and on the app's pay rates, which can be changed without negotiation.

There is also the question of control. Although gig workers are officially independent, apps often track their performance closely. A delivery rider whose ratings fall too low may find that they receive fewer orders, or are removed from the platform altogether, sometimes without a clear explanation.

In several countries, courts have ruled that some gig workers should be treated as employees with basic rights. Companies argue that this would increase costs and reduce the flexibility that workers value.

The debate is likely to continue. Many experts believe a middle path is possible: keeping flexible working hours while guaranteeing minimum protections, such as insurance against accidents.
? c | What is the main attraction of gig work for many people? | *Flexibility | High pay | Free training | Job security | The second paragraph says so. | the main attraction is flexibility.
? c | What do gig workers usually not receive? | *Sick pay and holiday pay | Payment for their work | Customers | Flexible working hours | The third paragraph explains. | they typically do not receive sick pay, holiday pay or pension contributions.
? c | What can happen to a delivery rider whose ratings drop too low? | *They may receive fewer orders. | They receive guaranteed sick pay. | They can negotiate higher pay rates. | They automatically become employees. | Because apps track performance closely, a delivery rider with low ratings may get fewer orders or lose platform access. | may find that they receive fewer orders
? c | What have courts in several countries ruled? | *Some gig workers should be treated as employees. | No gig workers can count as employees with rights. | All part-time drivers must leave full-time jobs. | Riders should never receive accident protection. | The fifth paragraph states that courts in several countries have ruled that certain gig workers deserve employee status and basic rights. | courts have ruled that some gig workers should be treated as employees with basic rights.
? c | What middle path do many experts suggest? | *Flexible hours with minimum protections | Banning gig apps | Paying workers only by the hour | Requiring fixed daily shifts | The last paragraph explains. | keeping flexible working hours while guaranteeing minimum protections

## Let children be bored | PF
Many parents today feel that their children should always be busy. After school, children go to music lessons, sports training and extra classes. At home, screens provide constant entertainment. Silence and empty time are often seen as problems to be solved.

But some psychologists argue that boredom is actually good for children. When there is nothing to do, children are forced to find their own activities. They may invent games, build things from boxes, draw or simply daydream. These experiences help develop creativity, imagination and the ability to entertain themselves.

Boredom also teaches an important life skill: dealing with uncomfortable feelings. Adults regularly face boring tasks and quiet moments. Children who have never experienced boredom may find these situations very difficult and reach for their phones automatically.

This does not mean that structured activities are bad. Learning an instrument or playing a sport can teach discipline and teamwork. The problem arises when a child's schedule leaves no time for free play. Some studies suggest that children with less free time may find it harder to plan and organise their own activities later in life.

Experts suggest some practical steps. Parents can keep some afternoons free, limit screen time and resist the urge to solve boredom immediately. When a child says "I'm bored," a parent might reply, "What could you do?" At first, children may complain. But many parents report that, after a few days, their children become surprisingly inventive.
? c | How do many parents see empty time? | *As a problem to be solved | As essential | As a reward | As a welcome gift | The first paragraph explains. | Silence and empty time are often seen as problems to be solved.
? c | What can boredom help children develop? | *Creativity and imagination | Mathematical skills | Physical strength | Foreign languages | The second paragraph explains. | These experiences help develop creativity, imagination
? c | What is the writer's view on structured activities for children? | *They are not bad and can teach useful skills. | They are harmful and should all be cancelled. | They stop children from ever learning teamwork. | They matter more than having any free play. | The fourth paragraph clarifies that structured activities are not bad because they build discipline and teamwork, provided children also get free play. | This does not mean that structured activities are bad.
? c | What might a parent reply when a child says "I'm bored"? | *"What could you do?" | "Go and watch your phone." | "Let's book another class." | "I will find a game for you." | The last paragraph suggests replying "What could you do?" so children invent their own activities instead of expecting instant solutions. | a parent might reply, "What could you do?"
? c | How do children often change after a few days when parents stop solving their boredom? | *They become surprisingly inventive. | They remain unable to entertain themselves. | They complain more after those few days. | They lose interest in creative play. | Although children may complain initially, many parents find them becoming remarkably inventive after just a few days. | after a few days, their children become surprisingly inventive.

## Electric motorbikes on city streets | TP
In Vietnamese cities, motorbikes are everywhere. They are cheap, fast and practical in narrow streets. But they also produce a large share of urban air pollution and noise. Electric motorbikes are often presented as a solution.

Sales of electric two-wheelers have increased rapidly in recent years. They are quiet, produce no exhaust fumes and are cheap to run. Charging an electric motorbike costs much less than filling a petrol tank, and they need less maintenance because they have fewer moving parts.

However, many buyers remain hesitant. The most common concern is range: many models can travel only around eighty kilometres on a full charge, which may not be enough for long journeys. Charging stations are still limited, and many people live in apartment buildings without a place to charge. Batteries can also be expensive to replace after several years.

There are environmental questions too. An electric motorbike is only as clean as the electricity that charges it. If that electricity comes mainly from coal power plants, the overall benefit is smaller, although cities still gain from cleaner air on the streets. Batteries also need to be recycled properly to avoid pollution.

Some manufacturers are experimenting with battery-swapping stations, where riders exchange an empty battery for a full one in a few minutes. Several cities are also considering limits on petrol motorbikes in central areas. If these efforts succeed, the sound of city traffic could change dramatically in the next decade.
? c | Why are electric motorbikes cheap to run? | *Charging costs less than petrol and they need less maintenance | They are free to buy | They never need batteries | Charging is free everywhere | The second paragraph explains. | Charging an electric motorbike costs much less than filling a petrol tank
? c | About how far can many models travel on a full charge? | *Around eighty kilometres | Around eighteen kilometres | Around eight hundred kilometres | Less than eight kilometres | The third paragraph explains that range worries buyers because many electric motorbikes travel only about eighty kilometres per full charge. | many models can travel only around eighty kilometres on a full charge
? c | What does the text say about charging stations for electric motorbikes? | *They are still limited. | They are available everywhere. | They are built in every apartment. | They swap batteries in two hours. | The third paragraph notes that charging stations remain limited, making it difficult for apartment residents to recharge. | Charging stations are still limited
? c | When is the environmental benefit smaller? | *When the electricity comes mainly from coal | When riders go fast | When it rains | When riders swap batteries | The fourth paragraph explains. | If that electricity comes mainly from coal power plants, the overall benefit is smaller
? c | What happens at battery-swapping stations? | *Riders exchange an empty battery for a full one | Batteries are recycled | Motorbikes are repaired | New tyres are fitted | The last paragraph explains. | riders exchange an empty battery for a full one in a few minutes.

## Is handwriting still important? | ED
In many classrooms, keyboards and touchscreens are replacing pens and paper. Students type their notes, submit homework online and take exams on computers. Some schools have reduced the time they spend teaching handwriting. Is this a problem?

Researchers have found some reasons to keep handwriting. Studies of young children suggest that writing letters by hand helps them recognise letters and learn to read more quickly than typing does. The physical movements involved seem to strengthen the connection between the shape of a letter and its sound.

For older students, the way notes are taken also matters. Students who type notes in lectures can often write down almost every word the lecturer says. Students who write by hand cannot keep up, so they have to listen, select the most important ideas and summarise them in their own words. Several studies have found that this deeper processing helps them understand and remember the material better.

On the other hand, typing has clear advantages. It is faster, easier to edit and essential for most jobs. For students with certain learning difficulties, such as dyslexia, typing can make writing much more accessible.

Most experts do not argue for a choice between the two. Instead, they recommend teaching handwriting well in the early years and introducing typing gradually. For note-taking, the key is not the tool but the method: whether by hand or on a laptop, students learn best when they summarise ideas rather than copying everything.
? c | What have some schools done? | *Reduced the time spent teaching handwriting | Banned computers | Stopped teaching reading | Stopped giving online homework | The first paragraph says so. | Some schools have reduced the time they spend teaching handwriting.
? c | How does handwriting help young children? | *They recognise letters and learn to read more quickly | They write faster | They make fewer spelling mistakes | They learn to type faster | The second paragraph explains. | writing letters by hand helps them recognise letters and learn to read more quickly
? c | Why do handwritten notes help understanding? | *Students have to select and summarise ideas | They are neater | They are shorter to read | Students write down every single word | The third paragraph explains. | they have to listen, select the most important ideas and summarise them in their own words.
? c | How can typing benefit students with learning difficulties like dyslexia? | *It makes writing much more accessible. | It teaches letter shapes more quickly. | It slows down lecture note-taking. | It avoids using computers in exams. | The fourth paragraph states that typing offers real benefits and makes writing far easier to access for learners with dyslexia. | typing can make writing much more accessible.
? c | According to experts, what matters most for note-taking? | *The method, not the tool | Typing every single word | Choosing pens over laptops | Taking notes only in early years | In the final paragraph, experts explain that summarising ideas is what matters most for learning, whether students write by hand or type. | the key is not the tool but the method

## Plastic we cannot see | EN
When people think of plastic pollution in the ocean, they often imagine floating bottles and bags. But some of the most worrying pollution is invisible. Microplastics are tiny pieces of plastic, smaller than five millimetres, and they have been found almost everywhere scientists have looked: in deep oceans, Arctic ice, drinking water and even the air.

Some microplastics come from larger plastic items that break down slowly in sunlight and waves. Others are produced directly. Synthetic clothes, such as those made of polyester, release thousands of tiny fibres every time they are washed. Car tyres also release particles as they wear down on roads.

Marine animals often mistake microplastics for food. Fish, shellfish and even tiny plankton eat them, and the particles can move up the food chain. Researchers are still studying the effects on human health. So far, the evidence is unclear, but many scientists believe it is wise to reduce exposure where possible.

Cleaning microplastics from the ocean is almost impossible because the particles are so small and widely spread. For this reason, experts focus on prevention. Some countries have banned tiny plastic beads in cosmetics. Engineers are developing filters for washing machines that catch fibres before they enter wastewater.

Individuals can help too. Washing synthetic clothes less often and at lower temperatures reduces the number of fibres released. Choosing natural materials, reducing single-use plastic and supporting better waste management all help address the problem at its source.
? c | How small are microplastics? | *Smaller than five millimetres | Larger than five centimetres | About five metres across | Roughly fifty millimetres wide | The first paragraph defines microplastics as tiny plastic pieces measuring under five millimetres across. | smaller than five millimetres
? c | How do synthetic clothes produce microplastics? | *They release tiny fibres when washed | They melt in the sun | They are thrown into the sea | They dissolve in the rain | The second paragraph explains. | release thousands of tiny fibres every time they are washed.
? c | What do scientists currently know about how microplastics affect human health? | *The evidence is still unclear. | Serious harm is firmly proven. | They are proven completely safe. | Humans never eat or breathe them. | According to the third paragraph, scientists are still investigating human health impacts, and the evidence remains unclear so far. | So far, the evidence is unclear
? c | Why do experts focus on prevention? | *Cleaning microplastics from the ocean is almost impossible | Prevention is cheaper than nothing | Fish prefer clean water | Microplastics dissolve within a few days | The fourth paragraph explains. | Cleaning microplastics from the ocean is almost impossible
? c | What can individuals do? | *Wash synthetic clothes less often and at lower temperatures | Buy more synthetic clothes | Wash clothes every day | Wash clothes in hotter water | The last paragraph says so. | Washing synthetic clothes less often and at lower temperatures reduces the number of fibres released.

## The bilingual advantage | ED
More than half of the world's population speaks at least two languages. For a long time, some people believed that growing up with two languages might confuse children or slow their development. Today, research paints a very different picture.

Bilingual children may mix languages when they are very young, but this is a normal part of learning, not a sign of confusion. By school age, most can separate their languages easily and switch between them depending on who they are talking to.

Some studies suggest that managing two languages may strengthen certain mental skills. Because bilingual people constantly choose which language to use, they practise focusing attention and ignoring distractions. However, scientists disagree about how large these benefits are, and some recent studies have found smaller effects than earlier research suggested.

What is clearer are the social and practical benefits. Bilingual people can communicate with a wider range of people, access more information and often find it easier to understand different cultures. In many careers, speaking more than one language is a valuable advantage. For children of immigrant families, keeping their parents' language also helps them maintain close relationships with grandparents and relatives.

Experts advise parents who want to raise bilingual children to be consistent. One common approach is for each parent to speak a different language to the child. Another is to use one language at home and another outside. Above all, children need plenty of real, enjoyable experiences in both languages: stories, songs and conversations, not just lessons.
? c | What did some people once believe about growing up with two languages? | *It might confuse children | It was the best way to learn | It was impossible | It only worked for teenagers | The first paragraph explains. | growing up with two languages might confuse children or slow their development.
? c | What does mixing languages at a young age indicate in bilingual children? | *It is a normal part of learning. | It is a clear sign of confusion. | It slows down school development. | It prevents separating languages later. | The second paragraph explains that young bilingual children mix languages as a natural learning step rather than out of confusion. | this is a normal part of learning, not a sign of confusion.
? c | What do scientists disagree about? | *How large the mental benefits are | Whether bilingual people exist | Whether languages can be learned | Whether social benefits exist | The third paragraph explains. | scientists disagree about how large these benefits are
? c | For children of immigrant families, who does keeping their parents' language help them stay close to? | *Grandparents and relatives | Primary school teachers | Scientists and researchers | Only friends outside the home | The fourth paragraph notes that keeping their parents' language helps immigrant children maintain strong ties with grandparents and relatives. | maintain close relationships with grandparents and relatives.
? c | What do children need above all? | *Plenty of real, enjoyable experiences in both languages | Many grammar lessons | Only one language at home | Daily dictionary memorisation | The last paragraph explains. | children need plenty of real, enjoyable experiences in both languages

## Working in a coworking space | WK
Not long ago, people who worked independently had two main choices: work from home or rent a small private office. Today, there is a popular third option, the coworking space.

A coworking space is a shared office where people from different companies work side by side. Members pay a monthly fee, which is usually much lower than renting a private office. In return, they get a desk, fast internet, meeting rooms and often free coffee. Some spaces also offer extras such as events, workshops and even yoga classes.

Many members say the biggest benefit is not the facilities but the people. Freelancers who work at home often feel isolated. In a coworking space, they can chat during breaks, share ideas and find new clients. A designer might meet a programmer who needs help with a website, for example.

There are also downsides. Open spaces can be noisy, and it can be hard to concentrate when people are on the phone nearby. Some members also worry about privacy when they discuss confidential information.

Interestingly, coworking spaces are no longer used only by freelancers. Large companies now rent desks for small teams or for employees who live far from the main office. As more companies adopt flexible working, many experts expect coworking spaces to become a normal part of working life, especially in big cities where office rents are high.
? c | What is a coworking space? | *A shared office for people from different companies | A café | A private office for one company | A home office for one person | The second paragraph explains. | A coworking space is a shared office where people from different companies work side by side.
? c | What do many members say is the biggest benefit? | *The people | The free coffee | The yoga classes | The fast internet | The third paragraph says so. | the biggest benefit is not the facilities but the people.
? c | What does the text say about noise levels in coworking spaces? | *Open spaces can be noisy. | They are always very quiet. | Phone calls are never allowed. | They are quieter than home offices. | The fourth paragraph warns that open coworking areas can be noisy, making it difficult to concentrate near people on phone calls. | Open spaces can be noisy
? c | Besides freelancers, who now rents desks in coworking spaces? | *Large companies | Private landlords | Yoga instructors | Local coffee shops | The final paragraph notes that large companies now rent coworking desks for small teams and employees living far from the main office. | Large companies now rent desks for small teams
? c | What do many experts predict about the future of coworking spaces? | *They will become a normal part of working life. | They will only be used by freelance designers. | They will disappear as office rents keep rising. | They will soon replace all flexible working. | As flexible work expands and city office rents remain high, experts expect coworking spaces to become a regular feature of working life. | many experts expect coworking spaces to become a normal part of working life

## Does volunteer travel help? | TR
Every year, thousands of young people travel abroad to volunteer. They teach in schools, build houses or care for animals, often paying organisations for the experience. This "voluntourism" is presented as a way to travel while helping others. But does it really help?

Supporters say that, when it is well organised, volunteer travel can make a positive difference. Volunteers with professional skills, such as doctors or engineers, can share knowledge with local people. Money paid by volunteers can fund projects that local communities have chosen themselves. Many volunteers also return home with a deeper understanding of global problems.

Critics, however, point to serious problems. Many projects use unskilled volunteers for work that local people could do, such as building schools, which takes jobs away from the community. Some organisations care more about making money from volunteers than about local needs.

Programmes involving children are especially controversial. Some orphanages, critics say, keep children in poor conditions because they attract donations and volunteers. Children may also form emotional attachments to volunteers who leave after a few weeks.

Experts suggest that people considering volunteer travel should ask some key questions. Does the project respond to needs identified by the local community? Are the volunteers' skills actually useful? How is the money spent? And does the project avoid direct, short-term work with vulnerable children?

For many people, the best way to help may be to donate to well-run local organisations or to travel responsibly as a tourist, spending money in locally owned businesses.
? c | What do volunteers often pay for? | *The experience offered by organisations | Their flights only | Local schools | Salaries for local builders | The first paragraph explains. | often paying organisations for the experience.
? c | According to supporters, which volunteers can make a positive difference? | *Volunteers with professional skills | All volunteers | Volunteers who stay one day | Volunteers without special training | The second paragraph explains. | Volunteers with professional skills, such as doctors or engineers, can share knowledge
? c | What criticism is made of using unskilled volunteers for tasks like building schools? | *It takes jobs away from local people. | It brings skilled doctors to villages. | It funds projects chosen by residents. | It leaves local workers with too much work. | The third paragraph explains that giving unskilled volunteers tasks local people could do, such as building schools, deprives the community of jobs. | which takes jobs away from the community.
? c | Why are programmes involving children especially controversial? | *Children may form attachments to volunteers who leave | Children don't like foreigners | They are too expensive | Volunteers never meet the children | The fourth paragraph explains. | Children may also form emotional attachments to volunteers who leave after a few weeks.
? c | Where does the text suggest spending money as a tourist? | *In locally owned businesses | At foreign-run orphanages | At volunteer travel companies | On short-term child projects | The final paragraph suggests helping communities responsibly by donating to good local charities or spending money in locally owned businesses. | spending money in locally owned businesses.

## When antibiotics stop working | HE
Antibiotics are among the most important discoveries in medical history. Before they were introduced in the 1940s, a small cut or a simple infection could be deadly. Today, however, doctors are increasingly worried that antibiotics are losing their power.

The problem is called antibiotic resistance. Bacteria can change, or evolve, over time. When antibiotics are used, most bacteria are killed, but a few may survive because of small genetic differences. These survivors multiply and pass on their resistance. The more often antibiotics are used, the faster this process happens.

A major cause is the unnecessary use of antibiotics. Many people take antibiotics for colds and flu, which are caused by viruses, not bacteria, so the medicine has no effect on them. Some patients also stop taking antibiotics as soon as they feel better, instead of finishing the full course. In many countries, antibiotics are also widely used in farming to make animals grow faster.

The consequences are serious. Infections that were once easy to treat are becoming harder to cure, and some bacteria resist almost all available drugs. Without effective antibiotics, routine operations and cancer treatments would become much riskier.

Solving the problem requires action at many levels. Doctors need to prescribe antibiotics only when necessary, and governments need to control their use in agriculture. Scientists are searching for new types of antibiotics, but this research is slow and expensive. Individuals can help by never demanding antibiotics for viral infections and by following medical advice carefully.
? c | When were antibiotics introduced? | *In the 1940s | In the 1840s | In the 1980s | In the 2000s | The first paragraph states that antibiotics were introduced in the 1940s, turning once-deadly cuts and infections into treatable conditions. | Before they were introduced in the 1940s
? c | Why do some bacteria survive antibiotics? | *Small genetic differences | They hide in food | Antibiotics are too weak | They turn into viruses | The second paragraph explains. | a few may survive because of small genetic differences.
? c | Why are antibiotics useless against colds and flu? | *These illnesses are caused by viruses | The doses are too small | Patients don't take them | Colds are caused by bad weather | The third paragraph explains. | which are caused by viruses, not bacteria
? c | Why are antibiotics widely used in farming in many countries? | *To make animals grow faster | To treat viral colds in humans | To stop bacteria from evolving | To make new medicines cheaper | The third paragraph points out that farms in many countries give animals antibiotics to make them grow faster, worsening resistance. | antibiotics are also widely used in farming to make animals grow faster.
? c | Why is research into new antibiotics difficult? | *It is slow and expensive | Bacteria no longer exist | Governments ban it | Old drugs still work everywhere | The last paragraph explains. | this research is slow and expensive.

## Smart homes and privacy | TE
Imagine a home where the lights turn on when you enter a room, the heating adjusts automatically and you can ask a speaker to play music or order groceries. For millions of people, this smart home is already reality.

Smart devices offer clear benefits. They can save energy by turning off lights and heating when nobody is home. They can make life easier for older people or people with disabilities, who can control their homes with their voice. Security cameras and smart locks allow owners to check their homes from anywhere.

However, these devices also collect large amounts of data. A smart speaker listens for its wake word and may record conversations. Smart TVs can track what you watch, and some devices share information with advertisers. Experts warn that this data can reveal a great deal about our daily routines: when we wake up, when we leave home and even when we argue.

Security is another concern. Like computers, smart devices can be hacked. In some cases, criminals have gained access to home cameras or used poorly protected devices to attack websites. Many devices are sold with weak default passwords that owners never change.

Experts recommend some simple precautions. Before buying a device, check what data it collects and how it is used. Change default passwords, install updates regularly and turn off features you do not need, such as microphones. Smart homes can be convenient, but it is important to stay in control of the information they collect.
? c | How can smart devices save energy? | *By turning off lights and heating when nobody is home | By using solar panels | By making homes smaller | By keeping TVs on overnight | The second paragraph explains. | turning off lights and heating when nobody is home.
? c | What can data from smart devices reveal? | *Our daily routines | Our bank passwords only | Nothing important | Only our electricity bills | The third paragraph explains. | this data can reveal a great deal about our daily routines
? c | What does the text say about the security of smart home devices against hacking? | *They can be hacked. | They cannot be hacked. | Only smart TVs are safe. | Criminals ignore cameras. | The fourth paragraph warns that, much like computers, smart home devices can be hacked by criminals. | smart devices can be hacked.
? c | What do many devices come with that owners never change? | *Weak default passwords | Hidden recording cameras | Disabled voice microphones | Automatic software updates | The fourth paragraph explains that many smart devices are sold with weak default passwords that owners fail to update. | Many devices are sold with weak default passwords that owners never change.
? c | Which precaution do experts recommend? | *Changing default passwords and installing updates | Never using the internet | Buying more devices | Sharing passwords with friends | The last paragraph says so. | Change default passwords, install updates regularly

## Farms with members | FD
In a typical supermarket, shoppers have no idea who grew their vegetables or how far they have travelled. Community-supported agriculture, often called CSA, offers a different model that connects consumers directly with local farmers.

The system works like a subscription. At the beginning of the growing season, members pay the farmer in advance for a share of the harvest. Then, every week, they receive a box of fresh vegetables and sometimes fruit, eggs or honey. The contents change with the seasons, so members eat what is fresh and local.

For farmers, the advance payment is extremely valuable. It provides money at the start of the season, when they need to buy seeds and equipment, and reduces their dependence on banks and supermarkets. It also means that members share some of the risk. If bad weather destroys part of the harvest, everyone receives a little less.

Members say they enjoy knowing where their food comes from. Many CSA farms invite members to visit, help with the harvest or attend seasonal festivals. Children in particular learn how food is grown.

The model is not for everyone. Members cannot choose exactly what they receive, so they may get a lot of a vegetable they rarely eat. Some people find it hard to pay several months in advance.

Nevertheless, CSA farms have spread to many countries. Supporters see them as a way to build stronger relationships between cities and the countryside, while supporting small farms and more sustainable agriculture.
? c | How does community-supported agriculture work? | *Members pay in advance for a share of the harvest | Farmers sell to supermarkets | Members grow their own food | Members pay only after harvest | The second paragraph explains. | members pay the farmer in advance for a share of the harvest.
? c | Why is the advance payment valuable for farmers? | *It provides money when they need seeds and equipment | It is a gift | It replaces all other income | It guarantees a full harvest | The third paragraph explains. | It provides money at the start of the season, when they need to buy seeds and equipment
? c | What happens to members' shares if bad weather destroys part of the harvest? | *Everyone receives a little less. | Everyone still gets the full share. | Members only pay at season's end. | Farmers cover all losses from banks. | Because CSA members share the risk of farming, bad weather reducing the harvest means everyone gets slightly less food. | everyone receives a little less.
? c | What can members do when they visit CSA farms? | *Help with the harvest or attend seasonal festivals | Choose the exact contents of every weekly box | Sell extra supermarket produce back to farmers | Delay all payments until the end of winter | The fourth paragraph says many CSA farms invite members to visit, lend a hand with the harvest or join seasonal festivals. | help with the harvest or attend seasonal festivals.
? c | What is one disadvantage of the model? | *Members cannot choose exactly what they receive | The food is not fresh | The farms are far away | Boxes arrive only once a year | The fifth paragraph explains. | Members cannot choose exactly what they receive
"""

PASSAGES["B2"] += """
## The art of apologising | CO
Everyone makes mistakes, but not everyone knows how to apologise. A poor apology can make a situation worse, while a good one can repair even a seriously damaged relationship.

Researchers who study apologies have identified several key elements. The first is a clear acknowledgement of responsibility. Phrases like "I'm sorry if you were offended" are often seen as weak, because they suggest the problem lies with the other person's reaction rather than with the speaker's behaviour. A stronger apology says, "I'm sorry I did this."

The second element is showing that you understand the harm caused. Explaining how your actions affected the other person shows empathy. However, long explanations of why you behaved badly can sound like excuses.

Third, an effective apology often includes an offer to repair the damage, if this is possible. In one study, this element was rated as one of the most important by people receiving apologies. Finally, a promise to change behaviour in the future gives the apology credibility, but only if the promise is kept.

Timing also matters. An apology that comes too quickly may seem automatic and insincere, while one that comes too late may seem forced. Some researchers suggest that people often feel more satisfied when they have had a chance to express their feelings first.

Of course, apologising requires humility, which is why many people find it difficult. Yet the benefits are significant. A sincere apology can restore trust, reduce anger and, often, strengthen a relationship rather than weaken it.
? c | Why is "I'm sorry if you were offended" seen as weak? | *It suggests the problem is the other person's reaction | It is too long | It is too formal | It accepts too much personal blame | The second paragraph explains. | they suggest the problem lies with the other person's reaction rather than with the speaker's behaviour.
? c | What can long explanations of bad behaviour sound like? | *Excuses | Empathy | Promises | Compliments | The third paragraph says so. | long explanations of why you behaved badly can sound like excuses.
? c | How did people receiving apologies rate an offer to repair the damage in one study? | *As one of the most important elements | As much less useful than long excuses | As a sign of a forced, insincere apology | As unnecessary if the apology is fast | The third paragraph notes that recipients in one study ranked an offer to repair damage among the most important parts of an apology. | this element was rated as one of the most important by people receiving apologies.
? c | What gives an apology credibility, if it is kept? | *A promise to change behaviour | A long excuse for past actions | A phrase like "if you were offended" | A fast, automatic reply straight away | The third paragraph states that promising to change future behaviour makes an apology believable, as long as the promise is kept. | a promise to change behaviour in the future gives the apology credibility
? c | What can happen if an apology comes too quickly? | *It may seem automatic and insincere | It always works better | It seems forced | It guarantees immediate trust | The fifth paragraph explains. | An apology that comes too quickly may seem automatic and insincere

## Living with less | DL
In recent years, a growing number of people have decided to own fewer things. This lifestyle, known as minimalism, has become popular through books, documentaries and social media, where people share photos of tidy, almost empty rooms.

Minimalists argue that owning fewer things can make life simpler and happier. They say that possessions take up not only space but also time and energy: we have to clean them, repair them, organise them and worry about them. By removing items they do not use or truly value, many people report feeling calmer and more focused.

Minimalism can also have financial and environmental benefits. People who buy less save money and produce less waste. Some use the money they save to work fewer hours, travel or pay off debts.

However, the movement has its critics. Some point out that minimalism is easier for people who are already wealthy. If you can afford to replace something whenever you need it, it is easy to give things away. For families with less money, keeping items "just in case" may be a sensible strategy rather than a bad habit. Others note the irony of minimalist products being sold at high prices.

Supporters respond that minimalism is not about owning a specific number of things or having a white, empty home. Rather, it is about being intentional, asking whether each purchase genuinely adds value to your life.

Whether or not people adopt the lifestyle fully, many agree that the question it raises is useful: how much do we really need?
? c | According to minimalists, what do possessions take up? | *Space, time and energy | Only space | Only money | Neither space nor energy | The second paragraph explains. | possessions take up not only space but also time and energy
? c | What do some minimalists use their saved money to do? | *To work fewer hours | To fill empty rooms | To buy useless items | To take on new debts | The third paragraph mentions that buying less saves money, allowing some minimalists to cut their working hours, travel or clear debts. | Some use the money they save to work fewer hours
? c | What do critics point out? | *Minimalism is easier for people who are already wealthy | Minimalism is too cheap | Minimalism damages the environment | Minimalism creates much more waste | The fourth paragraph explains. | minimalism is easier for people who are already wealthy.
? c | According to supporters, what is minimalism really about? | *Being intentional about purchases | Owning a fixed number of items | Living in a white, empty room | Buying expensive minimalist goods | Supporters argue that minimalism is not about exact item counts or empty white rooms, but about intentionally choosing items that add value. | it is about being intentional
? c | What irony do some critics note? | *Minimalist products are sold at high prices | Minimalists own many houses | Minimalism is popular on social media | Minimalist goods are given away free | The fourth paragraph explains. | the irony of minimalist products being sold at high prices.

## An ageing society | PF
Across the world, people are living longer and having fewer children. As a result, the proportion of older people in the population is growing rapidly. In some countries, more than a quarter of the population is already over sixty-five.

Longer lives are a remarkable achievement, made possible by better healthcare, nutrition and living conditions. But an ageing population also creates challenges. With fewer young people entering the workforce, there are fewer workers paying taxes to support pensions and healthcare for a growing number of retirees.

Healthcare systems face particular pressure. Older people are more likely to have long-term conditions such as diabetes, heart disease and dementia, which require ongoing care. Many countries already lack enough nurses and carers.

Families are also affected. In many cultures, adult children traditionally care for their elderly parents. But as families become smaller and more young people move to cities or abroad for work, this is becoming harder.

Governments are responding in different ways. Some are raising the retirement age so that people work longer. Others encourage immigration to fill labour shortages, or invest in technology, such as robots that help with care tasks.

There are also positive perspectives. Many older people remain healthy and active for years after retirement. They volunteer, care for grandchildren and share their experience with younger generations. Some experts argue that societies should stop seeing older people mainly as a burden and instead create more opportunities for them to contribute.
? c | Why is the proportion of older people growing? | *People live longer and have fewer children | More people move abroad | Healthcare is worse | People are having larger families | The first paragraph explains. | people are living longer and having fewer children.
? c | What problem does a smaller workforce cause? | *Fewer workers pay taxes to support pensions and healthcare | Too many jobs disappear | Wages fall | Governments collect too much tax | The second paragraph explains. | there are fewer workers paying taxes to support pensions and healthcare
? c | What staffing problem do many countries' healthcare systems already face? | *They lack enough nurses and carers. | They have too many young care workers. | They have fewer older patients to treat. | They no longer need ongoing care staff. | The third paragraph explains that growing care needs strain health systems that already do not have enough nurses and carers. | Many countries already lack enough nurses and carers.
? c | What are some governments raising? | *The retirement age | Barriers to immigration | Rules against care robots | Restrictions on seniors | The fifth paragraph states that some governments are raising the retirement age so citizens stay in work longer. | Some are raising the retirement age so that people work longer.
? c | What do some experts argue? | *Societies should create more opportunities for older people to contribute | Older people should stop working | Families should be larger | Older people should avoid volunteering | The last paragraph explains. | create more opportunities for them to contribute.

## Losing the dark | NW
For most of human history, people could look up at night and see thousands of stars. Today, about eighty percent of the world's population lives under skies affected by light pollution, and many children have never seen the Milky Way.

Light pollution is caused by artificial light that shines where it is not needed: street lamps that light the sky as well as the road, bright advertising screens and buildings that stay lit all night. The glow from cities can be seen from hundreds of kilometres away.

The loss of dark skies is not only a problem for astronomers. Many animals depend on natural patterns of light and darkness. Migrating birds can become confused by city lights and crash into buildings. Newly hatched sea turtles, which find the sea by moving towards the brightest horizon, may crawl towards roads instead. Insects are drawn to lights in huge numbers, which affects the animals that depend on them for food.

Humans may be affected too. Our bodies produce a hormone called melatonin in darkness, which helps regulate sleep. Exposure to bright light at night may disrupt this process.

Unlike many environmental problems, light pollution is relatively easy to reduce. Lights can be shielded so they point downwards, switched off when not needed or replaced with warmer, less intense colours. Some places have created "dark sky reserves", where lighting is carefully controlled. These areas have become popular with tourists who want to experience a truly dark night.
? c | About what percentage of the world's population lives under light-polluted skies? | *About eighty percent | About eighteen percent | Fewer than eight percent | Around twenty percent | The first paragraph reports that roughly eighty percent of people worldwide live beneath skies affected by light pollution. | about eighty percent of the world's population
? c | What causes light pollution? | *Artificial light that shines where it is not needed | The moon | Fires | Natural starlight | The second paragraph explains. | Light pollution is caused by artificial light that shines where it is not needed
? c | Why may sea turtles crawl towards roads? | *They move towards the brightest horizon | They look for food | They are afraid of the sea | They follow migrating birds | The third paragraph explains. | which find the sea by moving towards the brightest horizon
? c | When do human bodies produce the sleep hormone melatonin? | *In darkness | In bright light | Under city lamps | During daylight | The fourth paragraph explains that human bodies make melatonin in darkness, and night-time bright light can interfere with this process. | Our bodies produce a hormone called melatonin in darkness
? c | How difficult is it to reduce light pollution compared with many other environmental problems? | *It is relatively easy to reduce. | It is almost impossible to solve. | It requires rebuilding every city. | It can never be controlled locally. | Unlike many environmental threats, light pollution can be lowered fairly easily by shielding, dimming or turning off unneeded lights. | light pollution is relatively easy to reduce.

## Esports goes mainstream | HS
Twenty years ago, video games were seen by many as a hobby for teenagers in their bedrooms. Today, professional video gaming, known as esports, fills stadiums and attracts online audiences of millions.

Major esports tournaments offer prize money worth millions of dollars, and top players are treated like celebrities. Professional teams have coaches, analysts and even psychologists. Players often train for eight hours or more a day, studying strategies and practising reactions.

The industry's growth has been driven by streaming platforms, where fans can watch games live and interact with players. Sponsors, including major brands, have invested heavily, and some universities now offer scholarships for talented gamers.

Despite its popularity, esports faces questions. Is it really a sport? Supporters argue that it requires skill, strategy, teamwork and extremely fast reactions, just like traditional sports. Critics reply that it lacks physical exercise, which they see as essential to the definition of sport.

There are also concerns about players' wellbeing. Long training hours can lead to physical problems, such as wrist and back pain, as well as stress and burnout. Many professional careers are short, and some players retire before the age of twenty-five, often without qualifications for other jobs.

As a result, some teams now include physical exercise in training schedules, limit practice hours and encourage players to continue their education. Whatever people think about its status, esports is clearly here to stay, and its audience continues to grow.
? c | How were video games seen twenty years ago? | *As a hobby for teenagers in their bedrooms | As a professional sport | As an Olympic event | As a full-time career | The first paragraph explains. | video games were seen by many as a hobby for teenagers in their bedrooms.
? c | How long do players often train each day? | *Eight hours or more | Less than two hours | About three hours | At most four hours | The second paragraph says professional esports players frequently practise reactions and study strategies for eight hours or more daily. | Players often train for eight hours or more a day
? c | What has driven the industry's growth? | *Streaming platforms | Television news | Newspapers | Radio broadcasts | The third paragraph explains. | The industry's growth has been driven by streaming platforms
? c | Why do critics argue that esports is not really a sport? | *Because it lacks physical exercise | Because it needs no fast reactions | Because it involves no team strategy | Because nobody watches it in stadiums | Critics claim esports is not truly a sport because it lacks physical exercise, which they view as essential to sport. | Critics reply that it lacks physical exercise
? c | What have some teams done to protect players? | *Included exercise, limited practice and encouraged education | Increased training hours | Banned streaming | Discouraged further education | The last paragraph explains. | some teams now include physical exercise in training schedules, limit practice hours and encourage players to continue their education.

## Towards a cashless society | MS
In many cities, it is now possible to go for weeks without touching a coin or a banknote. People pay for coffee with their phones, transfer money to friends through apps and shop online with saved card details. Some countries are moving rapidly towards becoming cashless societies.

Digital payments offer clear advantages. They are fast and convenient, and they make it easier to track spending. Businesses save time and money on handling cash, and the risk of robbery is lower. Governments also benefit, because digital payments are easier to trace, which can reduce tax evasion and crime.

However, a cashless society also has disadvantages. Older people and those who are less comfortable with technology may find digital payments difficult. People without bank accounts, often those with the lowest incomes, risk being excluded from basic services.

There are also concerns about privacy. Every digital payment leaves a record, revealing where people go, what they buy and who they pay. Some people worry about how this information might be used by companies or governments.

Another issue is resilience. If payment systems fail because of technical problems, power cuts or cyberattacks, people may be unable to buy essential goods. Cash, by contrast, works without electricity or internet connections.

Because of these concerns, some countries that were moving quickly away from cash have changed course. They now require banks and shops to continue accepting cash, at least for essential services, so that everyone can still take part in the economy.
? c | Why do governments benefit from digital payments? | *They are easier to trace, reducing tax evasion and crime | They are free | They create jobs | They leave no digital records | The second paragraph explains. | digital payments are easier to trace, which can reduce tax evasion and crime.
? c | Who risks being excluded in a cashless society? | *People without bank accounts | Young people | Shop owners | Online shoppers | The third paragraph explains. | People without bank accounts, often those with the lowest incomes, risk being excluded
? c | Why do digital payments raise privacy concerns, according to the text? | *Every digital payment leaves a record. | Digital payments cannot be traced easily. | Cash records every item someone buys. | Companies ignore all payment records. | The fourth paragraph explains that every digital payment creates a record showing where people go, what they buy and whom they pay. | Every digital payment leaves a record
? c | What does cash work without? | *Electricity or internet connections | Coins or printed paper banknotes | Shops or local bank branches | Customers or essential services | The fifth paragraph notes that unlike digital systems, cash still functions when there are no electricity or internet connections. | Cash, by contrast, works without electricity or internet connections.
? c | What have some countries done? | *Required banks and shops to keep accepting cash | Banned cash completely | Stopped digital payments | Stopped printing new banknotes | The last paragraph explains. | They now require banks and shops to continue accepting cash

## The trouble with open-plan offices | WK
In the past few decades, many companies have removed walls and private offices, replacing them with large open-plan spaces where employees sit together at long rows of desks. The idea was to encourage communication, teamwork and creativity, while also saving money on space.

However, research has produced some surprising results. In one study, researchers measured how employees interacted before and after their company moved to an open-plan office. Instead of increasing, face-to-face conversations fell by around seventy percent. Employees sent more emails and messages instead.

Why would this happen? One explanation is that people feel a lack of privacy when everyone can see and hear them. To protect their concentration and personal space, many put on headphones and avoid conversations. Noise is another problem. Phone calls and nearby discussions make it difficult to focus on complex tasks, and studies have linked noisy environments to lower productivity and higher stress.

Open-plan offices may also spread illness more easily. Some research has found that employees in open offices take more sick days than those in private offices.

This does not mean that all open offices are bad. They can work well for teams whose tasks require constant collaboration. The problem is that most jobs require both collaboration and quiet, focused work.

As a result, many companies are now adopting more flexible designs. These offer a mix of spaces: open areas for teamwork, quiet rooms for concentration and small booths for phone calls, allowing employees to choose the environment that suits each task.
? c | What was the idea behind open-plan offices? | *To encourage communication and save money on space | To reduce teamwork | To give everyone a private office | To keep employees separated | The first paragraph explains. | The idea was to encourage communication, teamwork and creativity, while also saving money on space.
? c | By how much did face-to-face conversations fall in one study? | *Around seventy percent | Around seventeen percent | Fewer than seven percent | Almost ninety-nine percent | In one study described in the second paragraph, moving into an open-plan office caused face-to-face talks to drop by about seventy percent. | face-to-face conversations fell by around seventy percent.
? c | Why do many employees put on headphones? | *To protect their concentration and personal space | To listen to music for fun | Because managers require it | To hear colleagues more clearly | The third paragraph explains. | To protect their concentration and personal space, many put on headphones
? c | What has some research found about sick days among open-office employees compared with those in private offices? | *They take more sick days. | They take fewer sick days. | They take no sick days at all. | They take the same sick leave. | The fourth paragraph says open offices can spread illness more easily, so workers in them take more sick days than people in private offices. | employees in open offices take more sick days than those in private offices.
? c | What do flexible office designs offer? | *A mix of spaces for different tasks | Only open areas | Only private offices | Only small phone booths | The last paragraph explains. | These offer a mix of spaces

## Gardens on the roof | HF
Look down on many modern cities from above, and you might be surprised to see green. On rooftops once covered with concrete or metal, gardens are growing: grass, flowers, vegetables and even small trees.

Green roofs have a long history, but they have become increasingly popular as cities search for ways to deal with heat, flooding and pollution. A green roof is made of several layers, including a waterproof base, a drainage layer, soil and plants.

The benefits are numerous. Plants absorb heat, so buildings with green roofs stay cooler in summer and need less air conditioning. In winter, the extra layers provide insulation. Green roofs also absorb rainwater, which reduces the pressure on city drains during heavy storms and lowers the risk of flooding.

They also support nature. Bees, butterflies and birds find food and shelter on green roofs, creating small habitats in the middle of the city. Some green roofs are used to grow food for restaurants or local communities, and others provide pleasant spaces where office workers can relax.

There are challenges, however. Green roofs are more expensive to build than ordinary roofs, and not every building is strong enough to support the extra weight of wet soil. They also require regular maintenance, such as watering and removing weeds.

To encourage their use, some cities offer financial support or require green roofs on new large buildings. Supporters argue that, over time, the energy savings and environmental benefits more than justify the initial cost.
? c | Why have green roofs become more popular? | *Cities are looking for ways to deal with heat, flooding and pollution | They are cheaper than normal roofs | They need no maintenance | They weigh less than ordinary roofs | The second paragraph explains. | as cities search for ways to deal with heat, flooding and pollution.
? c | How do green roofs reduce flooding? | *They absorb rainwater | They make drains bigger | They stop rain falling | They push rainwater onto streets | The third paragraph explains. | Green roofs also absorb rainwater, which reduces the pressure on city drains
? c | Why cannot every building have a green roof? | *Not every building is strong enough for wet soil. | Small plants and grass make roofs far too warm. | Every city bans gardens on large new buildings. | Green roofs prevent rainwater from soaking in. | The fifth paragraph warns that wet soil adds considerable weight, which not all buildings are strong enough to support. | not every building is strong enough to support the extra weight of wet soil.
? c | What do some cities require on new large buildings? | *Green roofs | Metal roofs | Concrete roofs | Ordinary roofs | To boost energy savings and environmental benefits, some cities require green roofs on new large buildings. | require green roofs on new large buildings.
? c | What do supporters argue about the cost? | *Savings and benefits justify the initial cost over time | It is too high to justify | It is the same as ordinary roofs | It increases air conditioning costs | The last paragraph explains. | the energy savings and environmental benefits more than justify the initial cost.

## The placebo effect | HE
In medical trials, researchers often compare a new drug with a placebo, a pill that looks the same but contains no active medicine. Surprisingly, many patients who receive the placebo report that they feel better. This is known as the placebo effect.

The effect is particularly strong for conditions that involve subjective experiences, such as pain, nausea, tiredness and anxiety. In some studies, a significant proportion of patients receiving placebos experienced real improvements in their symptoms.

How can a pill with no medicine work? Scientists believe expectation plays a major role. When patients believe they are receiving treatment, the brain may release natural chemicals that reduce pain. The ritual of treatment, such as a visit to a doctor or the experience of taking a pill, may also influence how people feel.

Interestingly, details matter. Studies have found that two placebo pills can be more effective than one, that injections may work better than pills and that expensive placebos can work better than cheap ones. Even the colour of the pill can make a difference.

The placebo effect has limits. It cannot cure infections, mend broken bones or shrink tumours. Its effects are mainly on symptoms, not on the underlying disease.

The effect raises ethical questions. Is it acceptable for doctors to give placebos if patients believe they are real medicine? Recent research has found that placebos can sometimes help even when patients know they are taking them. This suggests that the experience of care itself may have healing power.
? c | What is a placebo? | *A pill that looks real but contains no active medicine | A new drug | A strong painkiller | A medicine that cures infections | The first paragraph explains. | a pill that looks the same but contains no active medicine.
? c | For which conditions is the placebo effect particularly strong? | *Pain, nausea, tiredness and anxiety | Broken bones | Infections | Tumours | The second paragraph says so. | such as pain, nausea, tiredness and anxiety.
? c | What do scientists believe plays a major role in the effect? | *Expectation | Active drugs | Broken bones | Low prices | The third paragraph explains that when patients expect real treatment, the brain may release natural chemicals that ease pain. | Scientists believe expectation plays a major role.
? c | What does the text say about a placebo's ability to shrink tumours? | *It cannot shrink tumours. | It can shrink most tumours. | It cures underlying tumours. | Expensive pills shrink them. | The fifth paragraph stresses that placebos mainly affect symptoms and cannot cure infections, mend bones or shrink tumours. | It cannot cure infections, mend broken bones or shrink tumours.
? c | What has recent research found about patients who know they are taking a placebo? | *Placebos can sometimes still help them. | Placebos never work unless hidden. | Patients stop feeling any care at all. | Only injections work in that situation. | The final paragraph notes that open placebos can still bring relief, suggesting the care experience itself has healing power. | placebos can sometimes help even when patients know they are taking them.

## Citizen scientists | EN
You don't need a laboratory or a university degree to contribute to science. Around the world, millions of ordinary people take part in "citizen science" projects, collecting data that helps researchers answer important questions.

Citizen science projects cover a wide range of subjects. Volunteers count birds in their gardens, record when flowers bloom, photograph insects, measure rainfall or monitor water quality in local rivers. Others work online, classifying images of galaxies, transcribing old documents or identifying animals in thousands of photos taken by hidden cameras.

For scientists, the benefits are enormous. Some projects require data from huge areas or over many years, which would be impossible for a small team of researchers to collect. Volunteers can provide observations from thousands of locations at the same time. Bird counts, for example, have helped scientists track how climate change is affecting migration patterns.

Data quality is sometimes a concern, because volunteers may make mistakes. Researchers address this by training participants, using simple methods and checking unusual results. With large numbers of observations, individual errors often have little effect on overall patterns.

Volunteers benefit too. Many say that taking part helps them learn about science and notice nature more carefully. For schools, citizen science offers a practical way for students to experience real research.

Some projects have led to remarkable discoveries, including new planets and previously unknown species. Perhaps most importantly, citizen science helps people feel connected to the world around them and to the scientific process.
? c | What is citizen science? | *Ordinary people collecting data for research | Scientists working in cities | A type of university degree | Students taking school exams | The first paragraph explains. | ordinary people take part in "citizen science" projects, collecting data that helps researchers answer important questions.
? c | Why are volunteers valuable to scientists? | *They can provide observations from thousands of locations | They are cheaper than computers | They know more than scientists | They never make recording mistakes | The third paragraph explains. | Volunteers can provide observations from thousands of locations at the same time.
? c | What have bird counts helped scientists track? | *How climate change is affecting migration patterns | How hidden cameras work inside laboratories | Why individual volunteers avoid nature walks | How many university degrees volunteers hold | The third paragraph explains that volunteer bird counts across many places help scientists monitor how climate change alters migration patterns. | Bird counts, for example, have helped scientists track how climate change is affecting migration patterns.
? c | How do individual volunteers' mistakes usually affect overall citizen science patterns? | *They often have little effect. | They always ruin the whole study. | They make large datasets useless. | They force scientists to stop checks. | The fourth paragraph explains that because citizen science gathers huge datasets, single mistakes rarely distort overall patterns. | individual errors often have little effect on overall patterns.
? c | What remarkable discoveries have some citizen science projects led to? | *New planets and previously unknown species | New laboratories and university degrees | Ways to prevent all volunteer errors | Methods to replace professional scientists | The final paragraph notes that citizen science work has led to major finds, including new planets and previously unknown species. | including new planets and previously unknown species.

## Ride-hailing and the city | TP
Within a few years, ride-hailing apps have transformed transport in cities around the world. With a few taps on a smartphone, passengers can book a car or motorbike, see the price in advance and track the driver's arrival.

For passengers, the advantages are clear. Ride-hailing is often cheaper and more convenient than traditional taxis, and the fixed price removes the worry of being overcharged. Ratings for drivers and passengers encourage good behaviour, and the record of every trip can increase safety.

For drivers, the apps offer flexible work. Many people drive part-time to supplement other income. However, drivers often complain about falling earnings, as companies take a significant commission from each ride and competition between drivers increases.

The impact on cities is complex. Early supporters predicted that ride-hailing would reduce car ownership and traffic. In some places, fewer young people now buy cars. However, several studies have found that ride-hailing has increased traffic in city centres, because cars often drive around empty while waiting for passengers, and some people use ride-hailing instead of buses or walking.

Traditional taxi drivers have also been affected. In many cities, they have protested, arguing that ride-hailing companies do not follow the same rules and licences.

Cities are responding with new regulations, such as limits on the number of vehicles, extra fees in busy areas and requirements for driver insurance. The challenge is to keep the convenience that passengers value while supporting public transport and reducing congestion.
? c | What removes the worry of being overcharged? | *The fixed price | Driver ratings | Cash payments | Extra city fees | The second paragraph explains. | the fixed price removes the worry of being overcharged.
? c | What do drivers often complain about? | *Falling earnings | Too few passengers ever | Long training | Inflexible working schedules | The third paragraph explains. | drivers often complain about falling earnings
? c | According to several studies, how has ride-hailing affected traffic in city centres? | *It has increased traffic. | It has reduced traffic there. | It has ended congestion. | It has cut empty driving. | Although early supporters expected less traffic, several studies found that ride-hailing actually increased congestion in city centres. | ride-hailing has increased traffic in city centres
? c | Why do cars add to traffic while waiting? | *They often drive around empty. | They stay parked off city streets. | They carry extra bus passengers. | They stop working during rush hours. | The fourth paragraph explains that ride-hailing vehicles worsen city congestion because they often cruise around empty between trips. | cars often drive around empty while waiting for passengers
? c | What have traditional taxi drivers argued? | *Ride-hailing companies do not follow the same rules | Ride-hailing is too slow | Passengers prefer taxis | Ride-hailing companies follow stricter laws | The fifth paragraph explains. | arguing that ride-hailing companies do not follow the same rules and licences.

## Waste on the plate | FD
Every year, restaurants throw away enormous amounts of food. Some of it is food that customers leave on their plates, but much is wasted before it ever reaches a table: ingredients that go bad, dishes prepared but not sold and vegetables rejected because they do not look perfect.

Food waste is not only a waste of money. Producing food requires land, water and energy, and when it ends up in landfill, it releases methane, a powerful greenhouse gas. Experts estimate that food waste is responsible for a significant share of global emissions.

Some restaurants have found creative ways to reduce waste. They plan menus more carefully, using the same ingredients in several dishes. Vegetable peels and leftover bread may become soups, sauces or stocks. Some chefs design dishes specifically to use parts of vegetables or animals that are usually thrown away.

Portion size is another factor. When portions are too large, customers often leave food behind. Several restaurants now offer smaller portions or allow customers to choose the size. Others encourage diners to take leftovers home.

Technology is also helping. Apps connect restaurants and bakeries with customers who can buy surplus food at a discount at the end of the day. Some businesses use smart scales to measure what is thrown away, helping chefs identify where waste happens.

Food that cannot be sold can often be donated to charities or composted. Reducing waste requires effort, but many restaurants find that it also reduces costs, making it good for both the environment and business.
? c | Where is much restaurant food wasted? | *Before it reaches a table | Only on customers' plates | In delivery trucks | Only in home kitchens | The first paragraph explains. | much is wasted before it ever reaches a table
? c | What gas does food in landfill release? | *Methane | Oxygen | Nitrogen | Helium | The second paragraph explains that wasted food sent to landfill emits methane, a powerful greenhouse gas. | it releases methane, a powerful greenhouse gas.
? c | What may vegetable peels and leftover bread become? | *Soups, sauces or stocks | Animal food only | Decorations | Packaging materials | The third paragraph says so. | Vegetable peels and leftover bread may become soups, sauces or stocks.
? c | How do some apps help restaurants reduce surplus food waste at the end of the day? | *By letting customers buy it at a discount | By throwing imperfect vegetables in landfills | By forcing diners to order much larger meals | By hiding how much kitchen food is discarded | The fifth paragraph describes apps linking eateries with shoppers who can buy leftover food cheaply at the end of the day. | customers who can buy surplus food at a discount at the end of the day.
? c | What financial effect do many restaurants experience when they reduce food waste? | *It also reduces their costs. | It always increases their costs. | It forces them to double prices. | It hurts their overall business. | The final paragraph points out that cutting food waste takes effort, yet many restaurants find it lowers their expenses too. | many restaurants find that it also reduces costs

## The influencer economy | SH
A decade ago, the word "influencer" was rarely used. Today, influencers, people with large followings on social media, are a major force in marketing. Brands pay them to promote products, from clothes and cosmetics to holidays and financial services.

Companies value influencers because their followers often trust them more than traditional advertisements. Influencers share their daily lives, and followers may feel they know them personally. A recommendation from someone who seems like a friend can be very persuasive.

Interestingly, influencers do not always need millions of followers. So-called micro-influencers, with smaller audiences of a few thousand people, often have closer relationships with their followers and higher levels of engagement. For brands, they may also be much cheaper.

However, the industry faces criticism. In many cases, followers cannot tell whether a post is a genuine recommendation or a paid advertisement. Many countries now require influencers to label sponsored content clearly, but these rules are not always followed.

There are also concerns about the effects on young people. Influencers often present carefully edited images of perfect lives, bodies and possessions. Some studies suggest that constantly comparing oneself with these images can lower self-esteem and encourage excessive spending.

On the other hand, some influencers use their platforms positively, sharing educational content, promoting mental health awareness or supporting social causes. Experts encourage followers, especially young people, to think critically about what they see: Who benefits from this post? Is it an advertisement? Does it show reality?
? c | Why do companies value influencers? | *Followers often trust them more than traditional advertisements | They are always cheap | They make the products | They pay brands to promote goods | The second paragraph explains. | their followers often trust them more than traditional advertisements.
? c | What is an advantage of micro-influencers? | *Closer relationships with followers and higher engagement | Millions of followers | Television shows | Higher prices for brands | The third paragraph explains. | often have closer relationships with their followers and higher levels of engagement.
? c | How consistently do influencers follow rules requiring them to label sponsored content? | *They are not always followed. | They are always followed strictly. | They apply only to micro-influencers. | They ban all brand recommendations. | The fourth paragraph notes that although many countries require clear sponsorship labels, influencers do not always obey those rules. | these rules are not always followed.
? c | What can constant comparison with edited images lower? | *Self-esteem | Brand trust | Excessive spending | Follower engagement | The fifth paragraph warns that constantly comparing oneself with idealised influencer photos can reduce self-esteem and spur overspending. | can lower self-esteem and encourage excessive spending.
? c | What do experts encourage followers to do? | *Think critically about what they see | Stop using social media | Become influencers | Trust every online recommendation | The last paragraph explains. | Experts encourage followers, especially young people, to think critically about what they see

## Learning from failure | WK
In many cultures, failure is seen as something shameful. Students fear bad grades, employees hide mistakes from their managers, and entrepreneurs whose businesses close may be seen as losers. Yet some of the most successful companies and individuals argue that failure is an essential part of success.

Consider the world of start-ups. Most new businesses fail within a few years. However, research suggests that entrepreneurs who have failed before are often more successful in their next attempts. They have learned what does not work, built networks and developed resilience.

Some organisations now actively encourage employees to share failures. A few companies even hold regular meetings where teams discuss projects that did not succeed and what they learned. The aim is to create an environment where people feel safe enough to take risks and admit mistakes early, before small problems become large ones.

This idea is sometimes called psychological safety. Studies of teams have found that the most effective ones are not those that make the fewest mistakes, but those where members feel comfortable talking openly about errors. In hospitals, for example, teams that report mistakes more often may actually be safer, because problems are identified and corrected.

Of course, learning from failure does not mean celebrating carelessness. The value of a failure depends on what we do afterwards: reflecting honestly, understanding the causes and changing our approach.

Educators are also applying these ideas, encouraging students to see mistakes as opportunities to learn rather than signs of a lack of ability.
? c | How is failure seen in many cultures? | *As something shameful | As a reason to celebrate | As unimportant | As a sign of great ability | The first paragraph explains. | In many cultures, failure is seen as something shameful.
? c | Why are entrepreneurs who have failed often more successful next time? | *They have learned what doesn't work and developed resilience | They have more money | They are older | They never change their ideas | The second paragraph explains. | They have learned what does not work, built networks and developed resilience.
? c | What is the idea of feeling safe to admit mistakes called? | *Psychological safety | Start-up resilience | Careless failure | Lack of ability | The fourth paragraph states that an environment where team members feel comfortable speaking openly about mistakes is called psychological safety. | This idea is sometimes called psychological safety.
? c | What do studies say about mistakes in the most effective teams? | *They do not simply make the fewest mistakes. | They are always the ones with zero mistakes. | They strictly hide mistakes from managers. | They report fewer mistakes in hospitals. | Research finds that top-performing teams are defined not by having the fewest errors, but by talking openly about mistakes so problems get fixed. | the most effective ones are not those that make the fewest mistakes
? c | What does the text say about carelessness when learning from failure? | *Learning from failure does not celebrate it. | Learning from failure means praising it. | Careless mistakes require no reflection. | Managers should ignore all careless errors. | The fifth paragraph clarifies that learning from failure is not about rewarding carelessness, but about reflecting honestly and improving. | learning from failure does not mean celebrating carelessness.

## Connected but lonely? | TE
Social media was designed to connect people. Today, billions of users share photos, send messages and follow the lives of friends and strangers. Yet many people, especially young adults, report feeling lonely. Could social media be part of the problem?

The relationship is complex. Some studies have found that people who spend a lot of time on social media are more likely to feel lonely and anxious. However, this does not necessarily mean that social media causes loneliness. It is also possible that lonely people spend more time online looking for connection.

Researchers have found that how people use social media matters more than how much. Active use, such as messaging friends, commenting thoughtfully and organising meetings, tends to be linked with positive feelings. Passive use, such as endlessly scrolling through other people's posts, is more often linked with negative feelings.

One reason may be social comparison. Social media often shows the highlights of other people's lives: holidays, celebrations and achievements. Comparing our ordinary lives with these carefully selected moments can make us feel that we are missing out.

Social media can also replace rather than support face-to-face interaction. Time spent online may reduce time spent with friends in person, which research suggests is particularly important for wellbeing.

On the other hand, social media can be a lifeline for people who feel isolated, such as those with rare illnesses or those living far from family. Experts suggest a balanced approach: using social media to strengthen real relationships, not to replace them.
? c | What do many people report despite social media? | *Feeling lonely | Feeling more connected than ever | Having more friends in person | Spending less time on screens | The first paragraph explains. | many people, especially young adults, report feeling lonely.
? c | What do studies show about whether social media directly causes loneliness? | *They do not prove it causes loneliness. | They prove it always causes loneliness. | They show lonely people avoid going online. | They show active use always harms mood. | The second paragraph explains that linking heavy social media use with loneliness does not prove social media is the cause. | this does not necessarily mean that social media causes loneliness.
? c | Which use of social media is linked with positive feelings? | *Active use, like messaging friends | Endless scrolling | Watching advertisements | Comparing lives with others' highlights | The third paragraph explains. | Active use, such as messaging friends, commenting thoughtfully and organising meetings, tends to be linked with positive feelings.
? c | What can comparing our lives with others' highlights make us feel? | *That we are missing out | Closer to distant relatives | More satisfied with daily life | Ready for face-to-face meetings | The fourth paragraph says measuring ordinary daily life against people's curated highlights can make us feel we are missing out. | can make us feel that we are missing out.
? c | For whom can social media be a lifeline? | *People who feel isolated | People with many friends | Professional influencers | People who dislike online messaging | The last paragraph explains. | social media can be a lifeline for people who feel isolated

## Museums go digital | ED
Not long ago, visiting a famous museum meant travelling to it. Today, many of the world's great collections can be explored from a laptop or phone. Museums have put millions of images online, created virtual tours and even developed apps that use augmented reality.

Digitisation has clear benefits. People who cannot travel because of cost, distance or disability can now see artworks and historical objects in high detail. Students and researchers can study collections without visiting archives in person. Online images often allow viewers to zoom in on details that would be impossible to see in a crowded gallery.

Museums also use technology to attract new audiences. Interactive exhibitions, online games and social media campaigns appeal to younger visitors who might otherwise find museums boring.

Some people worried that putting collections online would reduce the number of visitors. In fact, many museums report the opposite. Seeing objects online often makes people want to experience them in person. A photograph, however detailed, cannot fully reproduce the scale, texture or atmosphere of an original artwork.

Digitisation also raises questions. Creating and maintaining digital collections is expensive, and smaller museums may lack the resources. There are debates about copyright and about whether museums should charge for high-quality images.

Despite these challenges, most experts see digital technology as an opportunity. Rather than replacing the museum experience, it extends it, allowing museums to reach people far beyond their walls and to preserve records of fragile objects for future generations.
? c | Who benefits from digitisation? | *People who cannot travel, students and researchers | Only museum staff | Only tourists | Only art dealers | The second paragraph explains. | People who cannot travel because of cost, distance or disability can now see artworks
? c | Why do museums use interactive exhibitions and online games? | *To attract younger visitors | To reduce costs | To replace their buildings | To charge higher entry fees | The third paragraph explains. | appeal to younger visitors who might otherwise find museums boring.
? c | How has putting collections online affected visitor numbers at many museums? | *Many museums report the opposite. | Visitor numbers dropped sharply. | Virtual tours kept people away. | Galleries lost younger visitors. | Instead of reducing attendance, online collections have led many museums to report the opposite, as seeing items online inspires visits. | many museums report the opposite.
? c | What can a photograph not fully reproduce? | *The scale, texture or atmosphere | High-detail zoomable artwork images | Virtual tours and museum games | Digital records of fragile objects | The fourth paragraph explains that even detailed photos cannot fully capture an original artwork's physical scale, texture or atmosphere. | cannot fully reproduce the scale, texture or atmosphere of an original artwork.
? c | What challenge do smaller museums face? | *They may lack the resources | They have too many visitors | They cannot use social media | They own no historical objects | The fifth paragraph explains. | smaller museums may lack the resources.

## Living with heatwaves | NW
Heatwaves, periods of unusually hot weather lasting several days, are becoming more frequent and more intense in many parts of the world. Scientists link this trend to climate change, and they warn that extreme heat is one of the deadliest weather hazards.

Unlike storms or floods, heatwaves cause little visible damage, so their dangers are often underestimated. Yet extreme heat can be life-threatening. When the body cannot cool down, people may suffer heat exhaustion or heatstroke. Older people, young children, outdoor workers and people with health conditions are especially at risk.

Cities are particularly vulnerable because of the urban heat island effect. Buildings and roads absorb heat during the day and release it at night, so temperatures stay high even after sunset, preventing people from recovering.

Many cities have created heat action plans. These include early warning systems that alert residents before heatwaves, and cooling centres, air-conditioned public buildings where people can rest. Some cities send volunteers to check on older people living alone, because many heat-related deaths happen at home.

Long-term solutions focus on design. Planting trees, creating parks, using reflective materials on roofs and roads and designing buildings with better ventilation can all reduce temperatures.

Individuals can protect themselves too. Experts recommend drinking water regularly, avoiding strenuous activity during the hottest hours, wearing light clothing and keeping homes cool by closing curtains during the day. Checking on neighbours, especially elderly ones, is also a simple action that can save lives.
? c | Why are the dangers of heatwaves often underestimated? | *They cause little visible damage | They are very short | They happen only in deserts | They always cool down overnight | The second paragraph explains. | heatwaves cause little visible damage, so their dangers are often underestimated.
? c | Why do temperatures in cities stay high after sunset? | *Buildings and roads release heat at night | There is no wind | People use more cars | Parks keep streets warmer | The third paragraph explains. | Buildings and roads absorb heat during the day and release it at night
? c | What are cooling centres? | *Air-conditioned public buildings where people can rest | Early warning systems that alert people before heatwaves | Outdoor city parks planted with shade trees and grass | Private apartments designed with reflective roof tiles | The fourth paragraph defines cooling centres as air-conditioned public buildings where residents can take shelter and rest during extreme heat. | cooling centres, air-conditioned public buildings where people can rest.
? c | Where do many heat-related deaths happen, explaining why cities send volunteers to check on older people? | *In people's homes | In cooling centres | In shaded parks | Under street trees | The fourth paragraph notes that cities send volunteers to check on older people living alone because many heat-related deaths occur at home. | many heat-related deaths happen at home.
? c | What do experts recommend? | *Closing curtains during the day | Exercising at noon | Wearing dark clothes | Drinking less water | The last paragraph says so. | keeping homes cool by closing curtains during the day.

## Pets and wellbeing | AN
Many pet owners say their animals make them happier, and research increasingly supports this view. Studies have linked pet ownership with lower stress, reduced feelings of loneliness and even better physical health.

Dogs, in particular, encourage physical activity. Owners who walk their dogs regularly are more likely to meet recommended levels of exercise. Walking a dog also creates social opportunities, as owners often stop to chat with neighbours and other dog walkers.

Pets can also provide emotional support. Stroking an animal has been shown to lower heart rate and blood pressure in some studies. For people who live alone, a pet can offer companionship and a reason to keep a daily routine. Some hospitals and care homes now use therapy animals to comfort patients and residents.

However, researchers caution against simple conclusions. Some studies have found no clear difference in wellbeing between pet owners and non-owners. It is also possible that people who are already healthier and happier are more likely to own pets.

Pet ownership also brings responsibilities and costs. Animals require time, attention, food and veterinary care. When people underestimate these demands, pets may be neglected or given up. Animal shelters receive many animals from owners who could no longer care for them.

Experts advise people considering a pet to think carefully about their lifestyle, budget and living space. The right pet, chosen thoughtfully, can bring great joy, but the decision should be made with the animal's wellbeing in mind as well as the owner's.
? c | What do studies link pet ownership with? | *Lower stress and less loneliness | Higher stress | More illness | Higher blood pressure | The first paragraph explains. | lower stress, reduced feelings of loneliness and even better physical health.
? c | How do dogs create social opportunities? | *Owners chat with others on walks | Dogs make phone calls | Owners join clubs automatically | Shelters organise weekly parties | The second paragraph explains. | owners often stop to chat with neighbours and other dog walkers.
? c | Where are therapy animals used? | *Hospitals and care homes | Dog-walking parks only | Crowded city shelters | Veterinary offices only | The third paragraph reports that some hospitals and care homes now bring in therapy animals to comfort patients and residents. | Some hospitals and care homes now use therapy animals
? c | What have some studies found when comparing the wellbeing of pet owners and non-owners? | *No clear difference in wellbeing | Much lower happiness in owners | Higher heart rates in all owners | Proof that pets cause loneliness | The fourth paragraph cautions against simple claims because some studies found no clear wellbeing difference between pet owners and non-owners. | Some studies have found no clear difference in wellbeing between pet owners and non-owners.
? c | What should people think about before getting a pet? | *Lifestyle, budget and living space | Only the pet's colour | The price of the pet only | Only the animal's age | The last paragraph says so. | think carefully about their lifestyle, budget and living space.

## Schools that look different | ED
Most people imagine a classroom as rows of desks facing a board at the front. This design has changed little in over a century. However, some architects and educators believe that the physical environment of a school has a significant effect on how students learn.

Research supports some of these ideas. Studies have found that natural light, good air quality and comfortable temperatures can improve concentration and test results. In one study of classrooms, factors such as light, temperature and air quality were linked to noticeable differences in students' progress.

New school designs often replace traditional classrooms with flexible spaces. Furniture can be moved easily, allowing students to work individually, in small groups or as a whole class. Some schools include quiet corners for reading, outdoor learning areas and large shared spaces where different classes can work together.

Supporters argue that these designs encourage collaboration, creativity and independence, skills that are important in modern workplaces. Students can choose the environment that suits each task.

Critics, however, warn that open, flexible spaces can be noisy and distracting, especially for students who need quiet to concentrate. Changing the building alone is not enough. Teachers need training and support to use new spaces effectively, otherwise they may simply teach in the traditional way in a new room.

Most experts agree that the best school buildings combine good basic conditions, such as light, fresh air and quiet, with flexibility. The building, they say, should support good teaching rather than replace it.
? c | How long has the traditional classroom design changed little? | *Over a century | About ten years | Since last year | About five years | The first paragraph says so. | This design has changed little in over a century.
? c | Which factors were linked to students' progress? | *Light, temperature and air quality | Desk colours | The number of teachers | School uniform styles | The second paragraph says so. | factors such as light, temperature and air quality were linked to noticeable differences in students' progress.
? c | What is true about the furniture in new flexible school spaces? | *It can be moved easily. | It is fixed in neat rows. | It fits only whole classes. | It bans quiet reading corners. | The third paragraph explains that movable furniture in flexible spaces lets students switch smoothly between individual, small-group and whole-class work. | Furniture can be moved easily
? c | What do teachers need to use new spaces effectively? | *Training and support | Fixed rows of desks | Noisier open rooms | Less natural light | The fifth paragraph warns that redesigning buildings alone fails unless teachers get training and support to use flexible spaces well. | Teachers need training and support to use new spaces effectively
? c | What do most experts agree about school buildings? | *They should support good teaching, not replace it | They should all be open spaces | They are unimportant | They can replace good teachers | The last paragraph explains. | The building, they say, should support good teaching rather than replace it.

## The city after dark | PT
When the offices close and the sun goes down, many cities do not sleep. Restaurants, bars, theatres, cinemas, night markets, delivery services and hospitals keep running. Together, these activities form what planners call the night-time economy.

In many large cities, the night-time economy is worth billions of dollars and employs a significant number of people. It also contributes to a city's identity and attractiveness. Lively evening streets draw tourists and make cities more appealing places to live, especially for young people.

However, managing the city at night presents challenges. Residents living near busy entertainment areas often complain about noise, litter and anti-social behaviour. Public transport may stop running late at night, leaving workers and visitors with limited options to get home safely. Night-shift workers, such as cleaners, nurses and security guards, may face long and expensive journeys.

Some cities have appointed a "night mayor", an official responsible for night-time issues. This person works with businesses, residents, police and transport providers to find solutions. Measures may include night buses, better street lighting, rules on noise and opening hours, and programmes to make venues safer.

Experts also encourage cities to diversify night-time activities. Instead of focusing only on bars and alcohol, they suggest late opening of museums, libraries, shops and sports facilities. This can attract a wider range of people, including families and older residents, and create a safer, more welcoming atmosphere.

Planned well, the night-time economy can benefit the whole city, not only those who enjoy going out late.
? c | What does the night-time economy include? | *Restaurants, theatres, delivery services and hospitals at night | Only bars | Only offices | Only daytime schools | The first paragraph lists it. | Restaurants, bars, theatres, cinemas, night markets, delivery services and hospitals keep running.
? c | What do residents near busy entertainment areas complain about? | *Noise, litter and anti-social behaviour | Too few shops | High taxes | Empty, silent streets | The third paragraph explains. | Residents living near busy entertainment areas often complain about noise, litter and anti-social behaviour.
? c | What is the official responsible for night-time issues called? | *A night mayor | A shift guard | A late cleaner | A venue owner | The fourth paragraph explains that some cities appoint a "night mayor" to coordinate night-time solutions with residents, businesses, police and transport services. | Some cities have appointed a "night mayor"
? c | What do experts advise cities to do with their night-time activities? | *Diversify beyond bars and alcohol | Focus only on bars and alcohol | Close libraries and museums early | Stop running night buses altogether | The fifth paragraph says experts advise opening museums, libraries and sports venues late instead of relying only on bars and alcohol. | Instead of focusing only on bars and alcohol
? c | Which activity do experts suggest opening late? | *Museums and libraries | Schools | Banks | Factories | The fifth paragraph says so. | they suggest late opening of museums, libraries, shops and sports facilities.

## A second career | WK
In the past, many people expected to stay in the same profession for their whole working lives. Today, career changes are increasingly common. People retrain as nurses after years in banking, leave office jobs to become teachers or start businesses in completely new fields, sometimes in their forties or fifties.

There are many reasons for these changes. Some people feel that their work lacks meaning. Others are affected by technology, as automation changes or eliminates certain jobs. Longer working lives also play a role. If people work until their late sixties or seventies, a career that began at twenty-two may not remain satisfying for over forty years.

Changing careers can be challenging. It may involve returning to education, accepting a lower salary at first and starting at a junior level. Some people worry about competing with younger colleagues or about whether employers will value their age.

However, career changers often bring valuable strengths. Skills developed in one field, such as communication, management and problem-solving, can be useful in another. Experience of life and work can also make people more patient and confident.

Experts offer some advice. Before making a big change, it can help to try the new field through volunteering, short courses or conversations with people who already work in it. Financial planning is also important, especially if retraining will take time.

Perhaps most importantly, career changers need to accept that the transition may take time. For many, however, the reward of doing work they genuinely enjoy makes the effort worthwhile.
? c | What did people in the past expect? | *To stay in the same profession their whole lives | To change careers often | To retire at forty | To work only part-time | The first paragraph explains. | many people expected to stay in the same profession for their whole working lives.
? c | Which reason for career changes is mentioned? | *Technology changing or eliminating jobs | Shorter working lives | Higher salaries everywhere | Compulsory job swaps | The second paragraph explains. | Others are affected by technology, as automation changes or eliminates certain jobs.
? c | What financial challenge can changing careers involve at the beginning? | *Accepting a lower salary at first | Immediately earning a higher wage | Skipping all financial planning | Starting straight at senior level | The third paragraph explains that switching careers can require returning to education, starting as a junior and accepting lower pay initially. | accepting a lower salary at first
? c | What is one way to try a new field before changing? | *Volunteering in the new field | Skipping financial planning | Rushing into a sudden transition | Avoiding people in that job | The fifth paragraph recommends testing a new career beforehand through volunteering, short courses or speaking with people already in the field. | try the new field through volunteering, short courses or conversations with people who already work in it.
? c | What do career changers need to accept? | *The transition may take time | They will earn more immediately | They must change again soon | Their past experience has no value | The last paragraph explains. | career changers need to accept that the transition may take time.

## Corridors for wildlife | AN
As cities, roads and farms expand, natural habitats are increasingly divided into small, isolated pieces. For many animals, this is a serious problem. Populations trapped in small areas may struggle to find food, mates and new territory, and they become more vulnerable to disease and inbreeding.

One solution is the wildlife corridor, a strip of habitat that connects separate natural areas. Corridors can take many forms: belts of forest between parks, hedges along fields, tunnels under roads or bridges covered with plants that allow animals to cross busy motorways safely.

Research suggests that corridors can be effective. In some regions, wildlife bridges over highways have significantly reduced collisions between vehicles and large animals such as deer, which also makes roads safer for drivers. Cameras have recorded many species using these crossings, from bears to small mammals.

Corridors also help species adapt to climate change. As temperatures rise, many plants and animals need to move to cooler areas. Without connected habitats, they may be unable to do so.

Creating corridors is not always easy. It requires cooperation between governments, landowners and communities, and land for corridors can be expensive. Some critics question whether corridors work equally well for all species.

Nevertheless, many conservation experts see connectivity as essential. Protecting individual parks is important, they argue, but nature also needs pathways between them. Even small actions, such as planting native trees along rivers or leaving gaps in fences, can help create a network that allows wildlife to move and survive.
? c | What problem do animals in small, isolated areas face? | *Difficulty finding food, mates and territory | Too much food | Fewer predators | Lower risk of disease | The first paragraph explains. | may struggle to find food, mates and new territory
? c | What is a wildlife corridor? | *A strip of habitat connecting separate natural areas | A busy motorway built right through a large forest | A tall fence separating farms from city parks | An isolated piece of forest trapped by cities | The second paragraph defines a wildlife corridor as a strip of habitat linking separated natural spaces so animals can move safely. | a strip of habitat that connects separate natural areas.
? c | How have wildlife bridges over highways affected collisions with large animals like deer? | *They have significantly reduced them. | They have sharply increased them. | They have made roads far less safe. | They have stopped animals from crossing. | The third paragraph states that vegetated bridges over highways have greatly reduced collisions between vehicles and large animals such as deer. | wildlife bridges over highways have significantly reduced collisions
? c | How do corridors help with climate change? | *They allow species to move to cooler areas | They lower temperatures | They stop rain | They keep animals in one park | The fourth paragraph explains. | many plants and animals need to move to cooler areas.
? c | Which small action can help, according to the text? | *Planting native trees along rivers | Building more fences | Removing all hedges | Closing tunnels under roads | The last paragraph says so. | planting native trees along rivers or leaving gaps in fences

## Small homes, big ideas | HF
As house prices rise in many cities, some people are choosing to live in very small homes. The tiny house movement promotes homes of often less than thirty square metres, sometimes built on wheels so they can be moved.

Supporters are attracted by several advantages. Tiny houses cost much less to build or buy than conventional homes, allowing owners to avoid large mortgages. They use less energy for heating and cooling, and their small size encourages owners to buy fewer possessions. Many tiny house owners say they value the freedom this lifestyle gives them, including more time and money for travel and hobbies.

Design is crucial. Clever use of space allows tiny houses to include everything needed for daily life. Beds may be placed in lofts, tables may fold away and stairs may contain storage drawers.

However, tiny living is not for everyone. Families with children may find the space too limited, and sharing such a small area can create tension. Finding land can also be difficult. In many places, planning rules do not allow people to live permanently in tiny houses, or require minimum home sizes.

Critics also argue that tiny houses are not a real solution to housing shortages in cities, where land is the main cost. Some suggest that well-designed small apartments in dense buildings may be more practical.

Nevertheless, the movement has encouraged a wider debate about how much space people really need. Its ideas, efficient design and less consumption, influence the design of homes of all sizes.
? c | How big are tiny houses often? | *Less than thirty square metres | Over three hundred square metres | Around one hundred square metres | About eighty square metres | The first paragraph notes that the tiny house movement promotes homes frequently measuring under thirty square metres. | homes of often less than thirty square metres
? c | Why do tiny house owners avoid large mortgages? | *Tiny houses cost much less | Banks refuse loans | They rent instead | City land costs nothing | The second paragraph explains. | Tiny houses cost much less to build or buy than conventional homes, allowing owners to avoid large mortgages.
? c | How do designers save space? | *Beds in lofts and folding tables | Bigger windows | Fewer doors | Separate dining rooms | The third paragraph explains. | Beds may be placed in lofts, tables may fold away
? c | What do planning rules in many places say about living permanently in tiny houses? | *They do not allow permanent tiny-house living. | They permit permanent tiny-house living everywhere. | They ban all minimum size limits for houses. | They require tiny houses in dense city blocks. | The fourth paragraph explains that finding land is hard because local planning rules in many areas forbid living permanently in tiny houses. | In many places, planning rules do not allow people to live permanently in tiny houses
? c | What do critics argue? | *Tiny houses are not a real solution to city housing shortages | Tiny houses are too big | Tiny houses use too much energy | Tiny houses lower city land costs | The fifth paragraph explains. | tiny houses are not a real solution to housing shortages in cities

## The slow travel movement | TR
Many holidays follow a familiar pattern: several cities in a few days, a long list of famous sights and many photos. The slow travel movement suggests a different approach: staying longer in fewer places and experiencing them more deeply.

Slow travellers might spend weeks in a single town or region, renting an apartment rather than staying in hotels. They shop at local markets, learn a few words of the language and take time to get to know residents. Instead of rushing between attractions, they explore neighbourhoods on foot and visit places that are not in guidebooks.

The movement often favours slower forms of transport, such as trains, buses, bicycles or walking. Supporters say the journey itself becomes part of the experience, offering views and encounters that flights cannot provide. Avoiding short flights also reduces travellers' carbon emissions.

Slow travel can benefit local communities too. Travellers who stay longer tend to spend money in local shops, cafés and guesthouses rather than in large international chains. Spreading visitors throughout the year and across less famous areas can also reduce the pressure of overtourism in popular destinations.

Of course, slow travel requires time, which many people do not have. Most workers have limited holidays, and long trips can be expensive. However, supporters argue that the principles can apply to shorter trips: visiting fewer places, avoiding over-planning and leaving space for unexpected experiences.

As one slow traveller put it, "The goal is not to see everything, but to really see something."
? c | What does slow travel suggest? | *Staying longer in fewer places | Visiting as many cities as possible | Travelling only by plane | Staying only in international chains | The first paragraph explains. | staying longer in fewer places and experiencing them more deeply.
? c | Which transport does the movement often favour? | *Trains, buses, bicycles or walking | Planes | Cruise ships | Helicopters | The third paragraph says so. | such as trains, buses, bicycles or walking.
? c | Where do travellers who stay longer tend to spend their money, according to the text? | *In local shops, cafés and guesthouses | Mainly in large international hotel chains | Only on short flights between big cities | Almost exclusively at famous city sights | The fourth paragraph notes that longer stays bring tourist spending to local shops, cafés and guesthouses rather than big international chains. | Travellers who stay longer tend to spend money in local shops, cafés and guesthouses
? c | What do many people not have for slow travel? | *Enough time | Strict plans | Short flights | Hotel stays | The fifth paragraph points out that slow travel demands time, which most workers with limited holidays lack. | slow travel requires time, which many people do not have.
? c | According to the last quote, what is the goal? | *To really see something | To see everything | To take many photos | To rush through famous cities | The last paragraph quotes a traveller. | The goal is not to see everything, but to really see something.

## Why teenagers sleep late | HE
Parents often complain that teenagers stay up late at night and find it almost impossible to get up in the morning. It is easy to blame phones or laziness, but scientists say biology plays an important role.

During adolescence, the body's internal clock shifts. The release of melatonin, the hormone that makes us feel sleepy, begins later in the evening than it does in children or adults. As a result, many teenagers genuinely find it difficult to fall asleep before eleven o'clock, even if they go to bed earlier.

At the same time, teenagers need a lot of sleep, around eight to ten hours a night. When school starts early, many get far less. Sleep deprivation has been linked to poorer concentration, lower grades, mood problems and an increased risk of accidents.

Technology can make the situation worse. The light from screens delays the release of melatonin further, and social media and games keep the brain active.

Some schools have responded by starting the school day later. In several studies, a later start of even thirty to sixty minutes led to longer sleep, better attendance and improved mood. However, changing school times can be complicated, because it affects transport, parents' working schedules and after-school activities.

Experts also suggest steps families can take: keeping regular sleep times, even at weekends; limiting screens in the hour before bed; and keeping phones out of the bedroom at night. Understanding that teenagers' sleep patterns are partly biological may also help reduce conflict at home.
? c | What do scientists say plays an important role in teenagers' late sleeping? | *Biology | Laziness | Diet | Weather | The first paragraph explains. | scientists say biology plays an important role.
? c | What happens to melatonin release during adolescence? | *It begins later in the evening | It stops completely | It begins earlier | It happens only at midday | The second paragraph explains. | begins later in the evening than it does in children or adults.
? c | How much sleep do teenagers need? | *Around eight to ten hours | About four to six hours | Less than five hours | At least twelve hours | The third paragraph states that teenagers require around eight to ten hours of sleep every night. | around eight to ten hours a night.
? c | What happened in studies where schools started the day thirty to sixty minutes later? | *Longer sleep, better attendance and improved mood | Shorter sleep, lower grades and worse attendance | More daytime accidents and poorer concentration | No change in mood, attendance or sleep duration | The fifth paragraph reports that delaying school start times by even thirty to sixty minutes resulted in longer sleep, better attendance and improved mood. | led to longer sleep, better attendance and improved mood.
? c | What do experts suggest families do? | *Keep phones out of the bedroom at night | Let teenagers sleep until noon on school days | Remove all screens from the house | Stay up much later at weekends | The last paragraph says so. | keeping phones out of the bedroom at night.
"""

PASSAGES["C1"] = """
## The paradox of choice | SH
Modern consumers enjoy an almost unlimited range of options. A single supermarket may stock dozens of varieties of yoghurt, and online shops offer thousands of nearly identical products. It seems obvious that more choice should make people happier, since everyone can find exactly what suits them. Yet a growing body of research suggests that the relationship between choice and satisfaction is far more complicated.

In a frequently cited experiment, shoppers were offered samples of jam at a supermarket stand. When twenty-four varieties were displayed, more people stopped to taste them, but far fewer actually made a purchase than when only six varieties were available. The researchers concluded that an abundance of options can lead to "choice overload", in which people feel overwhelmed and postpone or avoid decisions altogether.

Even when people do choose, a wide range of alternatives can reduce their satisfaction. With so many possibilities, it is easy to imagine that a different option might have been better, and this sense of missed opportunity can turn a good decision into a source of regret. Psychologists distinguish between "maximisers", who search exhaustively for the best possible option, and "satisficers", who settle for one that is good enough. Studies indicate that maximisers often achieve objectively better outcomes but feel less content with them.

It would be wrong, however, to conclude that choice is undesirable. Subsequent studies have not always reproduced the jam experiment's dramatic results, and the effect seems to depend on how options are presented and how much people already know. Well-organised categories, clear comparisons and trusted recommendations can make large selections manageable.

The practical lesson may be that freedom of choice is valuable, but only when combined with the means to navigate it.
? c | What happened when twenty-four varieties of jam were displayed? | *More people tasted but fewer bought | More people bought jam | Nobody stopped at the stand | Almost everyone made a purchase | The second paragraph describes the result. | more people stopped to taste them, but far fewer actually made a purchase
? c | What term describes feeling overwhelmed by too many options? | *choice overload | missed opportunity | option scarcity | product comparison | The second paragraph explicitly states that an abundance of options can lead to "choice overload", causing people to feel overwhelmed. | an abundance of options can lead to "choice overload"
? c | How do maximisers differ from satisficers? | *They search exhaustively for the best option | They choose quickly | They avoid all decisions | They feel more content afterwards | The third paragraph explains. | who search exhaustively for the best possible option
? c | What do studies indicate about maximisers? | *They often achieve better outcomes but feel less content with them. | They usually settle quickly for an option that is simply good enough. | They typically feel more content than people who stop searching early. | They rarely experience regret because they examine every possible option. | The passage notes that maximisers often achieve objectively better outcomes yet feel less content with them. | Studies indicate that maximisers often achieve objectively better outcomes but feel less content with them.
? c | What does the final paragraph suggest? | *Choice is valuable when people can navigate it | Choice should be limited by law | People should never compare options | Choice is valuable without any guidance | The writer concludes. | freedom of choice is valuable, but only when combined with the means to navigate it.

## Money for nothing? | MS
The idea of a universal basic income, a regular payment made by the state to every citizen regardless of whether they work, has moved from the margins of political debate towards the mainstream. Its supporters come from surprisingly different backgrounds, and so do its critics.

Advocates argue that a basic income would provide security in an economy increasingly shaped by automation and unstable employment. Unlike traditional welfare systems, which often require complex applications and can penalise people for taking low-paid work, a universal payment would be simple and unconditional. Proponents claim this would reduce bureaucracy, eliminate the stigma attached to benefits and give people the freedom to retrain, care for relatives or start businesses.

Opponents raise two main objections. The first concerns cost: paying a meaningful amount to every adult would require substantial tax increases or cuts to other public services. The second is behavioural. Critics fear that guaranteed income would discourage work, weakening the economy and the sense of contribution that employment provides.

Evidence from pilot schemes offers a mixed picture. In several trials, recipients did not significantly reduce their working hours; some used the security to look for better jobs or pursue training. Many reported lower stress and improved health. However, most trials have been small, temporary and limited to particular groups, which makes it difficult to predict how a permanent, nationwide scheme would affect an entire economy.

As a result, the debate often reflects deeper differences in values: about what citizens owe one another, and about whether security or incentive is the more effective foundation for a productive society.
? c | What distinguishes a universal basic income from traditional welfare? | *It is simple and unconditional | It is paid only to the unemployed | It requires complex applications | It penalises taking low-paid work | The second paragraph explains. | a universal payment would be simple and unconditional.
? c | What is the behavioural objection to basic income? | *It might discourage people from working | It would be too complicated | It would increase bureaucracy | It would force people to work longer | The third paragraph explains. | Critics fear that guaranteed income would discourage work
? c | What did several basic-income trials find regarding recipients' working hours? | *Recipients did not significantly reduce their working hours. | Recipients significantly reduced the number of hours they worked. | Most recipients stopped working altogether during the pilot schemes. | Recipients were forbidden from taking part-time or low-paid work. | The passage reports that in several trials, recipients did not significantly reduce their working hours. | recipients did not significantly reduce their working hours
? c | Why is it hard to predict the effects of a permanent scheme? | *Most trials have been small, temporary and limited. | Most trials have been nationwide, permanent and unrestricted. | Recipients in every trial stopped working completely. | No trial has ever recorded health or job outcomes. | The text explains that most trials have been small, temporary and limited to particular groups, making nationwide effects hard to predict. | most trials have been small, temporary and limited to particular groups
? c | According to the final paragraph, what does the debate often reflect? | *Deeper differences in values | Disagreements about statistics only | Technical problems | Minor administrative disagreements | The last paragraph says so. | the debate often reflects deeper differences in values

## Who should the car protect? | TE
Self-driving cars promise to transform transport. Because human error contributes to the vast majority of road accidents, removing the driver could, in theory, save many lives. Yet the prospect of machines making life-or-death decisions has raised difficult ethical questions.

The most widely discussed is a modern version of a classic philosophical puzzle. Imagine a self-driving car whose brakes fail. It can continue straight and hit a group of pedestrians, or swerve and hit a wall, killing its passenger. How should the car be programmed to respond? A large international online survey asked millions of people versions of this question. Most respondents preferred that cars minimise the total number of deaths. However, many also said they would rather not buy a car programmed to sacrifice its own passengers.

Some engineers argue that such dramatic dilemmas are largely theoretical. In practice, they say, the priority is to design cars that avoid dangerous situations altogether by driving cautiously and reacting faster than humans can. Critics respond that even routine decisions, such as how much space to leave cyclists or how aggressively to merge into traffic, involve value judgements about acceptable risk.

There are also questions of responsibility. When a self-driving car causes an accident, who is to blame: the manufacturer, the software developer, the owner or the government that approved the technology? Existing laws were written for human drivers, and legal systems are still adapting.

What is clear is that these decisions cannot be left to engineers alone. Transparent public debate and clear regulation will be needed to ensure that the values programmed into machines reflect those of the societies that use them.
? c | Why could self-driving cars save lives in theory? | *Human error contributes to most accidents | They are slower | They have stronger brakes | They carry no human passengers | The first paragraph explains. | human error contributes to the vast majority of road accidents
? c | What contradiction did the survey reveal? | *People preferred minimising deaths but wouldn't buy cars that sacrifice passengers | People wanted cars to protect only pedestrians | People refused to answer | People wanted cars to decide outcomes randomly | The second paragraph explains. | many also said they would rather not buy a car programmed to sacrifice its own passengers.
? c | What do some engineers argue about dramatic life-or-death dilemmas for self-driving cars? | *They are largely theoretical. | They are the main priority in practical design. | They happen more often than routine driving decisions. | They are the only ethical question self-driving cars raise. | The passage notes that some engineers view these dramatic dilemmas as largely theoretical, focusing instead on avoiding danger altogether. | Some engineers argue that such dramatic dilemmas are largely theoretical.
? c | What were existing laws written for? | *human drivers | autonomous vehicles | software developers | car manufacturers | The text states that existing laws were written for human drivers, so legal systems are still adapting to self-driving cars. | Existing laws were written for human drivers
? c | What does the writer conclude? | *The decisions need public debate and regulation, not only engineers | Engineers should decide alone | Self-driving cars should be banned | Governments should avoid regulating the technology | The last paragraph explains. | these decisions cannot be left to engineers alone.

## The myth of multitasking | WK
Many people take pride in their ability to multitask: answering emails during meetings, checking messages while studying or listening to podcasts while writing reports. In fast-paced workplaces, multitasking is often seen as a sign of efficiency. Neuroscience, however, suggests that this confidence is largely misplaced.

Strictly speaking, the human brain cannot focus on two demanding tasks at once. What we call multitasking is usually rapid task-switching: moving our attention back and forth between activities. Each switch carries a cost. The brain must disengage from one set of rules and goals and load another, a process that takes time and increases the likelihood of errors. Researchers estimate that frequent switching can significantly reduce productivity, even if each individual switch seems to take only a fraction of a second.

Interestingly, studies have found that people who multitask most often are not better at it. In some experiments, heavy media multitaskers performed worse on tests requiring them to filter out irrelevant information. They appeared more easily distracted, perhaps because constant switching had become a habit.

There are exceptions. People can combine an automatic activity, such as walking, with a cognitive one, such as conversation, because the automatic task demands little attention. Problems arise when both tasks require conscious thought.

The implications for work and study are significant. Experts recommend structuring the day into blocks of focused time, disabling non-essential notifications and grouping similar tasks, such as replying to emails, into designated periods. Some organisations have experimented with "meeting-free" days to allow uninterrupted work. Although these strategies require discipline, they often produce better results in less time than the illusion of doing everything at once.
? c | What is multitasking usually, according to neuroscience? | *Rapid task-switching | True parallel focus | A rare talent | A guaranteed productivity boost | The second paragraph explains. | What we call multitasking is usually rapid task-switching
? c | What did experiments find about heavy media multitaskers? | *They were more easily distracted | They were better at filtering information | They worked faster | They showed superior concentration | The third paragraph explains. | They appeared more easily distracted
? c | Why can people combine an automatic activity like walking with conversation? | *The automatic task demands little attention. | The brain handles two demanding tasks simultaneously. | Conversation requires no conscious thought from the speaker. | Frequent task-switching improves both speed and accuracy. | The passage explains that walking is an automatic task that demands little attention, allowing people to hold a conversation at the same time. | because the automatic task demands little attention.
? c | What have some organisations experimented with? | *meeting-free days | compulsory multitasking | continuous notifications | unscheduled meetings | The final paragraph notes that some organisations have experimented with "meeting-free" days to enable uninterrupted work. | Some organisations have experimented with "meeting-free" days
? c | What is the writer's overall view of multitasking? | *It is largely an illusion that reduces productivity | It is the key to efficiency | It works for most demanding tasks | It delivers better results in less time | The writer concludes. | they often produce better results in less time than the illusion of doing everything at once.

## Growing food in the city | EN
More than half of the world's population now lives in cities, and that proportion is expected to grow. Feeding these urban populations depends on long supply chains that transport food across countries and continents. In recent years, interest has grown in producing more food within cities themselves.

Urban agriculture takes many forms: community gardens on vacant land, vegetables grown on rooftops, fish farms combined with plant cultivation, and high-tech indoor farms in which crops grow under artificial light in stacked layers. Supporters claim that these initiatives reduce transport emissions, provide fresh food in neighbourhoods where healthy options are scarce, and reconnect city dwellers with the origins of what they eat.

The social benefits are often as significant as the agricultural ones. Community gardens can bring together neighbours from different backgrounds, offer educational opportunities for children and provide therapeutic activity for people experiencing stress or isolation.

Nevertheless, the potential of urban agriculture should not be overstated. Land in cities is expensive and limited, and most staple crops, such as rice and wheat, require far more space than urban areas can provide. Indoor vertical farms can produce leafy greens efficiently, but their reliance on artificial lighting makes them energy-intensive, and their environmental benefits depend heavily on the source of that energy. Soil in former industrial areas may also be contaminated, requiring careful testing.

Most researchers therefore see urban agriculture as a complement to rural farming rather than a replacement for it. Its greatest value may lie less in the quantity of food produced than in strengthening communities, improving access to fresh produce and making cities more resilient to disruptions in global supply chains.
? c | What does urban food production depend on today? | *Long supply chains | Local farms only | Imported water | Rooftop gardens alone | The first paragraph explains. | Feeding these urban populations depends on long supply chains
? c | Which is a social benefit of community gardens? | *Bringing neighbours from different backgrounds together | Producing all staple crops | Lowering land prices | Replacing all rural agriculture | The third paragraph explains. | Community gardens can bring together neighbours from different backgrounds
? c | What does the text say about the energy use of indoor vertical farms? | *Their reliance on artificial lighting makes them energy-intensive. | They use very little energy compared with outdoor plots. | They operate entirely without artificial light throughout the year. | Their environmental benefits never depend on how energy is generated. | The passage explains that indoor vertical farms are energy-intensive because they rely on artificial lighting. | their reliance on artificial lighting makes them energy-intensive
? c | What may soil in former industrial areas be? | *contaminated | uncontaminated | untouched | pristine | The fourth paragraph warns that soil in former industrial areas may be contaminated and therefore requires careful testing. | Soil in former industrial areas may also be contaminated
? c | How do most researchers see urban agriculture? | *As a complement to rural farming | As a replacement for rural farming | As unnecessary | As the primary source of staples | The last paragraph explains. | as a complement to rural farming rather than a replacement for it.

## How habits form | HE
Much of what we do each day is not the result of conscious decisions but of habit. Researchers estimate that a large proportion of daily behaviour is performed almost automatically, from the route we take to work to the moment we reach for our phones. Understanding how habits form can therefore help people change behaviour more effectively than relying on willpower alone.

Psychologists often describe habits as loops consisting of three elements: a cue, a routine and a reward. The cue is a trigger, such as a time of day, a location or an emotion. The routine is the behaviour itself, and the reward is the benefit the brain associates with it. Over time, the connection between cue and routine strengthens until the behaviour occurs with little thought.

A popular belief holds that it takes twenty-one days to form a habit. Research does not support this precise figure. In one study, participants took anywhere from eighteen to more than two hundred days to make a new behaviour automatic, depending on the person and the complexity of the habit. Missing a single day, however, did not significantly harm the process.

Several strategies appear to help. Attaching a new habit to an existing routine, such as doing stretches after brushing your teeth, provides a reliable cue. Making the desired behaviour easier, for example by placing a book on your pillow, reduces the effort required. Conversely, adding friction to unwanted habits, such as keeping snacks out of sight, can weaken them.

Perhaps most importantly, research suggests that people who seem to have strong self-control often succeed not by resisting temptation constantly, but by designing environments in which temptation rarely arises.
? c | Why can understanding habits help people change behaviour? | *Much daily behaviour is automatic | Willpower always works | Habits are rare | Every action is consciously planned | The first paragraph explains. | a large proportion of daily behaviour is performed almost automatically
? c | What are the three elements of the habit loop? | *a cue, a routine and a reward | a goal, a plan and willpower | a rule, a schedule and friction | a wish, an effort and a target | The text states that psychologists often describe habit loops as having three elements: a cue, a routine and a reward. | a cue, a routine and a reward.
? c | What does research show about the popular belief that habits take twenty-one days to form? | *Research does not support that precise figure. | Research confirms that twenty-one days is always required. | Studies show every new habit becomes automatic within eighteen days. | Missing a single day always ruins the entire habit-forming process. | The passage explains that research does not support the twenty-one-day figure, as participants took anywhere from eighteen to over two hundred days. | Research does not support this precise figure.
? c | What is an example of adding friction to an unwanted habit? | *Keeping snacks out of sight | Placing a book on your pillow | Stretching after brushing teeth | Leaving snacks in plain view | The fourth paragraph gives the example. | keeping snacks out of sight
? c | How do people with strong self-control often succeed? | *By designing environments where temptation rarely arises | By resisting temptation constantly | By setting strict punishments | By avoiding all daily routines | The last paragraph explains. | by designing environments in which temptation rarely arises.

## Does language shape thought? | CO
For centuries, philosophers and linguists have debated whether the language we speak influences the way we think. In its strongest form, the idea suggests that language determines thought, so that speakers of different languages perceive the world in fundamentally different ways. Few researchers accept this extreme version today, but a growing body of evidence supports a weaker claim: that language can subtly shape attention, memory and perception.

Consider the way languages describe space. Some languages rely on relative terms such as "left" and "right", while others use absolute directions like north and south, even for small objects on a table. Studies of speakers of such languages have found that they maintain a remarkable sense of orientation, apparently because their language requires constant awareness of direction.

Colour offers another example. Languages divide the colour spectrum differently. Speakers of languages that have separate basic words for light and dark blue have been shown to distinguish between these shades slightly faster than speakers of languages that use a single word.

Grammar may also play a role. Languages differ in whether they require speakers to mark the gender of nouns, the timing of events or whether information was directly witnessed. Some researchers argue that such requirements encourage speakers to notice particular aspects of experience.

Critics caution that many of these effects are small and can disappear when people are given time to think or are taught new categories. Bilingual speakers often shift their perceptions depending on the language they are using, which suggests flexibility rather than fixed limits.

The emerging consensus is that language does not imprison thought, but it does provide habitual tools that make certain distinctions easier to notice.
? c | Which version of the idea do few researchers accept today? | *That language determines thought | That language influences attention | That languages differ | That bilinguals show mental flexibility | The first paragraph explains. | Few researchers accept this extreme version today
? c | What do speakers of languages using absolute directions maintain? | *A remarkable sense of orientation | Better colour vision | Faster reading | Stronger numerical skills | The second paragraph explains. | they maintain a remarkable sense of orientation
? c | What has research shown about speakers whose language has separate basic words for light and dark blue? | *They distinguish between those shades slightly faster. | They cannot perceive any difference between light and dark blue. | They take noticeably longer to identify different shades of blue. | They perceive colours identically regardless of the language spoken. | The third paragraph states that speakers whose languages have separate basic words for light and dark blue distinguish between those shades slightly faster. | have been shown to distinguish between these shades slightly faster
? c | What do bilingual speakers often shift depending on the language? | *their perceptions | their physical eyesight | their fixed cognitive limits | their biological hearing | The fifth paragraph states that bilingual speakers often shift their perceptions depending on the language they are using. | Bilingual speakers often shift their perceptions depending on the language they are using
? c | What is the emerging consensus? | *Language provides tools that make certain distinctions easier to notice | Language imprisons thought | Language has no effect on thinking | Language prevents learning new categories | The last paragraph explains. | it does provide habitual tools that make certain distinctions easier to notice.

## The doctor will see you online | HE
Not long ago, consulting a doctor almost always meant travelling to a clinic and waiting in a crowded room. Today, video consultations, remote monitoring devices and health apps are changing how healthcare is delivered. Telemedicine, once a niche service, has become part of mainstream medical practice in many countries.

The advantages are considerable. For patients in remote areas, telemedicine can eliminate long and expensive journeys. People with mobility difficulties or chronic conditions can receive regular follow-up care from home, and wearable devices can transmit data such as heart rate or blood sugar levels directly to medical teams, allowing problems to be detected earlier. For health systems under pressure, virtual consultations can reduce waiting times and free up clinic space.

However, telemedicine has clear limitations. Many diagnoses depend on physical examination, which cannot be performed through a screen. Doctors may miss subtle signs that would be obvious in person, and some patients find it harder to discuss sensitive issues remotely.

There are also concerns about inequality. Telemedicine requires a reliable internet connection, a suitable device and a degree of digital literacy. Older patients and those on low incomes, who often have the greatest health needs, may be the least able to benefit. Without careful planning, the shift to digital care could widen existing health gaps.

Privacy is another issue. Health data is highly sensitive, and the growing number of apps and devices increases the risk of data breaches.

Most experts envisage a hybrid model, in which digital tools handle routine follow-ups and monitoring while in-person care remains available for examinations and complex cases. The challenge will be to ensure that convenience does not come at the expense of quality or equity.
? c | Who benefits especially from telemedicine? | *Patients in remote areas | Doctors who prefer travelling | Only young people | Patients without internet access | The second paragraph explains. | For patients in remote areas, telemedicine can eliminate long and expensive journeys.
? c | What is a key limitation of telemedicine? | *Many diagnoses need a physical examination | It is always more expensive | It cannot use video | It prevents routine follow-up care | The third paragraph explains. | Many diagnoses depend on physical examination, which cannot be performed through a screen.
? c | What concern does the text raise about older and low-income patients regarding telemedicine? | *They may be the least able to benefit from it. | They are always the first group to benefit from it. | They generally have the fewest health needs of all patients. | They rarely face barriers involving devices or internet access. | The passage warns that older and low-income patients, despite often having the greatest health needs, may be the least able to benefit from telemedicine. | may be the least able to benefit.
? c | What does the growing number of apps and devices increase the risk of? | *data breaches | crowded waiting rooms | long clinic journeys | higher travel expenses | The fifth paragraph notes that health data is highly sensitive and that the growing number of apps and devices increases the risk of data breaches. | increases the risk of data breaches.
? c | What model do most experts envisage? | *A hybrid of digital and in-person care | Fully digital healthcare | No digital tools at all | Digital tools replacing every doctor | The last paragraph explains. | Most experts envisage a hybrid model

## The price of renewal | PT
When artists, students and young professionals move into a run-down urban neighbourhood, attracted by low rents, the area often begins to change. New cafés and galleries open, old buildings are renovated and property values rise. This process, known as gentrification, is one of the most contested issues in urban policy.

Supporters emphasise the benefits. Investment can improve housing quality, reduce crime and bring new businesses and jobs. Local governments gain higher tax revenues, which can fund better services. Long-term residents who own their homes may see the value of their property increase significantly.

Critics, however, focus on who benefits and who pays. As rents rise, many long-standing residents, particularly tenants on low incomes, are forced to move elsewhere, often far from their jobs, schools and social networks. Small family businesses may be replaced by expensive shops that cater to newcomers. Even residents who remain can feel like strangers in their own neighbourhood as its character and community life change.

Researchers disagree about the scale of displacement. Some studies have found that low-income residents in gentrifying areas are not necessarily more likely to move than those elsewhere, while others document significant losses of affordable housing. The effects appear to vary greatly depending on local housing markets and policies.

Cities have experimented with various responses, including rent controls, requirements for affordable units in new developments, and community land trusts, which keep land under collective ownership to preserve affordability.

Ultimately, the debate is less about whether neighbourhoods should improve than about ensuring that improvement benefits existing residents rather than replacing them.
? c | What often begins the process of gentrification? | *Artists and young professionals moving in for low rents | Factories opening | Governments building motorways | Cities imposing strict rent controls | The first paragraph explains. | When artists, students and young professionals move into a run-down urban neighbourhood, attracted by low rents
? c | Which group is most affected by rising rents, according to critics? | *Tenants on low incomes | Home owners | Local governments | Wealthy newcomers | The third paragraph explains. | particularly tenants on low incomes
? c | What do researchers say about the scale of displacement caused by gentrification? | *They disagree about how large the scale of displacement is. | They all agree that displacement is consistently very large. | They agree that gentrification never reduces affordable housing. | They find that displacement effects are identical across all cities. | The fourth paragraph explains that researchers disagree about the scale of displacement, as studies vary depending on local housing markets. | Researchers disagree about the scale of displacement.
? c | What do community land trusts keep under collective ownership? | *land | taxes | cafés | galleries | The fifth paragraph states that community land trusts keep land under collective ownership in order to preserve affordability. | which keep land under collective ownership to preserve affordability.
? c | What is the debate ultimately about, according to the writer? | *Ensuring improvement benefits existing residents | Whether neighbourhoods should improve at all | Stopping all investment | Raising property values at any cost | The last paragraph explains. | ensuring that improvement benefits existing residents rather than replacing them.

## What are the humanities for? | ED
In many countries, the number of students choosing subjects such as history, philosophy and literature has declined, while enrolment in science, technology and business has grown. Governments and universities, under pressure to demonstrate economic returns, have sometimes reduced funding for the humanities, arguing that they offer weaker career prospects.

Defenders of the humanities challenge this view on several grounds. First, they argue that the skills these subjects develop, such as critical thinking, clear writing, interpretation of complex texts and the ability to construct arguments, are highly valued by employers in many sectors. Graduates in the humanities, they point out, often build successful careers in law, media, public service and business, even if their starting salaries are lower.

Second, supporters contend that the value of education cannot be measured only in economic terms. The humanities help people understand human experience, examine moral questions and engage with cultures different from their own. In democratic societies, the ability to evaluate evidence, recognise manipulation and debate respectfully is arguably as important as technical expertise.

Third, many of the most pressing challenges of the modern world, from the ethics of artificial intelligence to climate policy, involve questions that technology alone cannot answer. Decisions about how new tools should be used require understanding of history, values and human behaviour.

Critics respond that students, often burdened with debt, are entitled to consider employability, and that universities have a duty to provide clear information about outcomes.

Increasingly, some institutions are seeking to bridge the divide, encouraging scientists to study ethics and humanities students to develop data skills, in the belief that the most valuable graduates will combine both perspectives.
? c | Why have some governments reduced funding for the humanities? | *They are under pressure to show economic returns | Students prefer them | They are too popular | Employers refuse to hire graduates | The first paragraph explains. | under pressure to demonstrate economic returns
? c | Which skill do defenders say the humanities develop? | *Critical thinking and clear writing | Laboratory techniques | Programming | Chemical engineering | The second paragraph lists them. | such as critical thinking, clear writing, interpretation of complex texts and the ability to construct arguments
? c | What do defenders of the humanities contend about measuring the value of education? | *It cannot be measured only in economic terms. | It should be measured solely in economic terms. | It depends exclusively on training in technical skills. | It should be judged entirely by starting salaries. | The passage explains that supporters of the humanities argue the value of education cannot be measured solely in economic terms. | the value of education cannot be measured only in economic terms.
? c | Which modern challenge does the text say technology alone cannot answer? | *the ethics of artificial intelligence | the calculation of economic returns | the tracking of graduate salaries | the growth of business enrolment | The fourth paragraph specifically cites the ethics of artificial intelligence and climate policy as challenges technology alone cannot answer. | from the ethics of artificial intelligence to climate policy
? c | How are some institutions bridging the divide? | *Encouraging scientists to study ethics and humanities students to learn data skills | Closing humanities departments | Banning business degrees | Removing ethics from science courses | The last paragraph explains. | encouraging scientists to study ethics and humanities students to develop data skills

## Paying to pollute? | EN
Carbon offsetting allows individuals and companies to compensate for their greenhouse gas emissions by funding projects that reduce or remove carbon dioxide elsewhere. A traveller might pay a small fee when booking a flight, for example, to support tree-planting or renewable energy projects in another country. In principle, the emissions from the flight are balanced by the reductions achieved through the project.

The appeal is obvious. Offsetting offers a way to take responsibility for emissions that are difficult to avoid, and it channels money into projects that may bring additional benefits, such as protecting forests or providing clean cooking stoves to households that would otherwise burn wood.

However, offsetting has attracted serious criticism. One problem is additionality: would the project have happened anyway, even without the payment? If a forest was never at risk of being cut down, paying to protect it does not reduce emissions. Another issue is permanence. Trees planted today may be destroyed by fire, disease or illegal logging decades later, releasing the stored carbon back into the atmosphere. Investigations have also found that some projects significantly overstated the emissions they prevented.

Critics further argue that offsetting can encourage complacency, allowing companies and consumers to continue polluting while claiming to be "carbon neutral". The priority, they insist, should be to reduce emissions directly.

In response, standards for verifying offset projects have been tightened, and some organisations now favour "carbon removal" methods with more measurable results. Many experts conclude that offsets can play a limited role, but only as a final step after every feasible effort has been made to cut emissions at their source.
? c | What does carbon offsetting allow people to do? | *Compensate for emissions by funding reduction projects elsewhere | Stop flying | Pay lower taxes | Fly without producing any emissions | The first paragraph explains. | compensate for their greenhouse gas emissions by funding projects that reduce or remove carbon dioxide elsewhere.
? c | What is the term for whether a project would have happened anyway? | *additionality | permanence | complacency | offsetting | The third paragraph identifies additionality as the question of whether an offset project would have happened even without the payment. | One problem is additionality
? c | Why is permanence a problem with planted trees? | *They may later be destroyed, releasing carbon | They grow too slowly | They need too much water | They fail to store any carbon | The third paragraph explains. | Trees planted today may be destroyed by fire, disease or illegal logging decades later
? c | What have investigations discovered about some carbon offset projects? | *They significantly overstated the emissions they prevented. | They consistently underestimated how much carbon they removed. | They completely eliminated all emissions from global air travel. | They guaranteed that planted trees could never burn in fires. | The passage states that investigations found some offset projects significantly overstated the emissions they prevented. | some projects significantly overstated the emissions they prevented.
? c | How do many experts see offsets? | *As a final step after cutting emissions at their source | As the main solution | As useless in all cases | As an alternative to cutting emissions | The last paragraph explains. | only as a final step after every feasible effort has been made to cut emissions at their source.

## Paying with attention | TE
Many of the most popular digital services, from social media platforms to search engines and video sites, are free to use. Yet they generate enormous revenues. The explanation lies in what some economists call the attention economy: users pay not with money but with their time and data, which companies sell to advertisers.

In this model, the more time users spend on a platform, the more advertisements they see and the more data they generate. Platforms therefore have strong incentives to maximise engagement. Features such as infinite scrolling, autoplay videos and personalised notifications are designed to keep users returning and remaining online for as long as possible.

Some former technology designers have openly acknowledged that these features draw on psychological research into habit and reward. Unpredictable rewards, such as not knowing whether new messages or likes will appear, are particularly powerful at encouraging repeated checking.

Critics argue that the attention economy has significant social costs. They link excessive use to reduced concentration, poorer sleep and anxiety, particularly among young people. Because algorithms tend to promote content that provokes strong emotional reactions, they may also amplify outrage and misinformation.

Defenders point out that users derive genuine value from these services, which provide communication, information and entertainment at no direct cost. They also note that the research on harms is still developing and that effects vary widely between individuals.

Proposed solutions range from individual strategies, such as turning off notifications, to regulatory measures, including restrictions on designs aimed at children and greater transparency about how algorithms rank content. Some designers advocate "humane technology" that respects users' time rather than exploiting it.
? c | How do users pay for free digital services in the attention economy? | *With their time and data | With subscriptions | With donations | With government subsidies | The first paragraph explains. | users pay not with money but with their time and data
? c | Why do platforms try to maximise engagement? | *More time means more advertisements and data | Users demand it by law | It reduces costs | It improves users' concentration | The second paragraph explains. | the more time users spend on a platform, the more advertisements they see and the more data they generate.
? c | What does the text say about unpredictable rewards on digital platforms? | *They are particularly effective at encouraging repeated checking. | They discourage users from returning to social media platforms. | They improve sleep and concentration among young users. | They reduce the number of advertisements that users view. | The third paragraph notes that unpredictable rewards, such as not knowing whether new messages or likes will appear, are especially powerful at encouraging repeated checking. | are particularly powerful at encouraging repeated checking.
? c | What kind of content do algorithms tend to promote? | *content that provokes strong emotional reactions | content that promotes calm offline reflection | content that explains how ranking systems function | content that hides all paid advertisements | The fourth paragraph explains that algorithms tend to promote content that provokes strong emotional reactions, which may amplify outrage and misinformation. | algorithms tend to promote content that provokes strong emotional reactions
? c | What do some designers advocate? | *Technology that respects users' time | More advertisements | Banning social media | Stronger habit-forming features | The last paragraph explains. | Some designers advocate "humane technology" that respects users' time rather than exploiting it.

## When a city is loved too much | TR
Venice, Barcelona and Kyoto share an unusual problem: they are too popular. Each year, millions of visitors crowd their historic streets, and in peak seasons residents can feel outnumbered in their own neighbourhoods. The phenomenon has become known as overtourism.

Tourism brings undeniable economic benefits, supporting jobs in hotels, restaurants, transport and retail. Yet when visitor numbers exceed what a place can sustainably absorb, the costs become increasingly visible. Narrow streets become congested, public transport overcrowded and fragile monuments damaged. Perhaps most significantly, the conversion of residential apartments into short-term rentals reduces the housing available to locals and pushes up rents, gradually hollowing out historic centres.

Several factors have contributed to the problem. Cheaper flights, the growth of cruise tourism and online rental platforms have made travel more accessible than ever. Social media has concentrated visitors at a limited number of photogenic locations, sometimes overwhelming previously quiet places within months.

Cities have responded with a variety of measures. Some have introduced tourist taxes or entry fees for day visitors at peak times. Others have restricted new hotels or short-term rentals in central districts, limited the number of cruise ships and redirected tour groups. Several destinations have launched campaigns encouraging visitors to explore lesser-known areas or travel outside peak seasons.

These policies are not without controversy. Businesses fear lost revenue, and critics argue that fees may turn historic cities into exclusive destinations for the wealthy. Nevertheless, there is growing consensus that unmanaged tourism risks destroying the very qualities that attract visitors in the first place. The challenge is to ensure that cities remain places to live, not merely places to visit.
? c | What is overtourism? | *Too many visitors for a place to absorb sustainably | A lack of tourists | Tourism in the countryside | Travel restricted to quiet seasons | The first and second paragraphs explain. | when visitor numbers exceed what a place can sustainably absorb
? c | How do short-term rentals affect historic centres? | *They reduce housing for locals and push up rents | They lower rents | They create more homes | They keep locals in city centres | The second paragraph explains. | reduces the housing available to locals and pushes up rents
? c | What has concentrated visitors at a limited number of locations? | *social media | tourist taxes | entry fees | housing shortages | The third paragraph states that social media has concentrated visitors at a limited number of photogenic locations. | Social media has concentrated visitors at a limited number of photogenic locations
? c | What does the text say about businesses' reaction to the new tourism policies? | *Businesses fear that the policies may cause lost revenue. | All businesses enthusiastically support the new policies. | Businesses welcome entry fees as a way to boost profits. | Businesses demand complete bans on hotels in central districts. | The fifth paragraph states that the new policies are controversial because businesses fear lost revenue. | Businesses fear lost revenue
? c | According to the writer, what is the challenge? | *Ensuring cities remain places to live | Attracting more cruise ships | Building more hotels | Maximising peak-season visitor numbers | The last paragraph explains. | The challenge is to ensure that cities remain places to live, not merely places to visit.

## A gentle push | MS
Traditional economic theory assumes that people make rational decisions, carefully weighing costs and benefits to maximise their own interests. Behavioural economics, which combines insights from psychology and economics, challenges this assumption. It shows that human decisions are influenced by habits, emotions, social norms and the way choices are presented.

One of the field's most influential ideas is the "nudge": a change in the way options are presented that predictably alters behaviour without restricting choice or significantly changing financial incentives. A classic example concerns pension savings. When employees must actively sign up for a workplace pension scheme, many never do, even if they intend to. When they are automatically enrolled but free to opt out, participation rises dramatically. The options are identical; only the default has changed.

Governments have used nudges in areas ranging from tax collection to public health. Letters telling taxpayers that most of their neighbours pay on time have increased compliance. Placing healthy foods at eye level in canteens has encouraged better diets.

Critics, however, raise concerns. Some argue that nudges can be manipulative, influencing people without their awareness. Others worry that governments may use nudges to avoid more effective but politically difficult policies, such as regulation or taxation. A nudge to recycle, for instance, may achieve less than reforming how packaging is produced.

Supporters respond that every presentation of choices influences behaviour in some way; there is no neutral option. The question is whether that influence serves people's own interests. Most agree that nudges should be transparent, easy to avoid and subject to public scrutiny, so that citizens retain control over their choices.
? c | What does behavioural economics challenge? | *The assumption that people decide rationally | The existence of markets | The value of money | The usefulness of psychology | The first paragraph explains. | challenges this assumption.
? c | What happened when employees were automatically enrolled in pensions? | *Participation rose dramatically | Participation fell | Nobody noticed | Most employees opted out | The second paragraph explains. | When they are automatically enrolled but free to opt out, participation rises dramatically.
? c | What effect did letters telling taxpayers that most neighbours pay on time have? | *They increased tax compliance. | They caused tax compliance to decline. | They imposed large financial penalties on taxpayers. | They removed citizens' freedom to choose payment options. | The third paragraph notes that letters informing taxpayers that most of their neighbours pay on time have increased compliance. | Letters telling taxpayers that most of their neighbours pay on time have increased compliance.
? c | What do some critics say nudges can be? | *manipulative | neutral | transparent | mandatory | The fourth paragraph notes that some critics consider nudges manipulative because they can influence people without their awareness. | Some argue that nudges can be manipulative
? c | What do most people agree nudges should be? | *Transparent, easy to avoid and open to scrutiny | Secret and permanent | Compulsory | Designed to restrict choice | The last paragraph explains. | nudges should be transparent, easy to avoid and subject to public scrutiny

## Trusting strangers online | TE
Every day, millions of people do something that would have seemed reckless a generation ago: they get into cars driven by strangers, sleep in strangers' homes and buy expensive items from people they have never met. Digital platforms have made this possible by creating systems designed to build trust between people who have no prior relationship.

Central to these systems are ratings and reviews. After each transaction, both parties evaluate each other, creating a public record of reputation. A host with hundreds of positive reviews or a driver with a high rating appears trustworthy, and users rely heavily on these signals when making decisions. Platforms also verify identities, process payments securely and offer guarantees if something goes wrong.

Research suggests these mechanisms work remarkably well. Most transactions occur without problems, and reputation systems create strong incentives for good behaviour, since a few negative reviews can seriously damage a person's income.

Yet reputation systems have weaknesses. Ratings tend to be inflated, with the vast majority of reviews clustered at the highest levels, which makes it difficult to distinguish between good and excellent service. Fear of retaliation may discourage honest negative feedback. Fake reviews remain a persistent problem.

There are also concerns about fairness. Studies have found evidence that users with certain names or profile photos may receive fewer bookings or lower ratings, reflecting biases that reputation systems can reproduce or even amplify. For workers whose livelihoods depend on ratings, a few unfair reviews can have serious consequences.

As platforms play an ever larger role in economic life, the design of trust systems has become an important question, not only for companies but also for regulators concerned with transparency and discrimination.
? c | What have digital platforms created? | *Systems to build trust between strangers | Free transport | Private clubs | Unverified cash exchanges | The first paragraph explains. | creating systems designed to build trust between people who have no prior relationship.
? c | Why do reputation systems encourage good behaviour? | *Negative reviews can damage a person's income | Users are paid for reviews | Reviews are anonymous | Drivers face no financial risk | The third paragraph explains. | since a few negative reviews can seriously damage a person's income.
? c | How are ratings usually distributed in online reputation systems? | *The vast majority cluster at the highest levels. | They are spread evenly from low to high scores. | Most reviews cluster near the lowest rating levels. | Very few users ever receive positive ratings online. | The fourth paragraph explains that ratings tend to be inflated, with the vast majority of reviews clustered at the highest levels. | the vast majority of reviews clustered at the highest levels
? c | What may discourage honest negative feedback? | *fear of retaliation | identity verification | secure payment systems | platform guarantees | The fourth paragraph states that fear of retaliation may discourage users from leaving honest negative feedback. | Fear of retaliation may discourage honest negative feedback.
? c | What fairness concern do studies raise? | *Biases linked to names or photos may affect bookings and ratings | All users are treated identically | Reviews are too long | Reputation systems remove all social bias | The fifth paragraph explains. | users with certain names or profile photos may receive fewer bookings or lower ratings

## The education gap | ED
Education is often described as the great equaliser, the means by which children from any background can improve their prospects. In practice, however, educational outcomes remain strongly linked to family income in many countries. Children from wealthier households are more likely to complete secondary school, attend university and obtain well-paid jobs.

The gap often appears early. By the time children start school, those from disadvantaged backgrounds may already lag behind in vocabulary and early literacy, partly because of differences in access to books, educational activities and high-quality early childcare. Without targeted support, these early disadvantages can widen over time.

Resources outside school also play a role. Wealthier families can afford private tutoring, extracurricular activities and quiet study spaces, all of which can improve performance. During long school holidays, children from low-income families may lose more of what they have learned, a phenomenon researchers call the "summer slide".

Schools themselves can reinforce inequality. In many places, schools in wealthy areas have more funding, experienced teachers and better facilities, while schools serving poorer communities struggle to recruit and retain staff.

Nevertheless, research identifies interventions that make a difference. High-quality early childhood education has shown long-term benefits, particularly for disadvantaged children. Small-group tutoring, well-trained teachers and programmes that involve parents can also narrow gaps. Some countries have reduced inequality by directing additional funding to schools with greater needs.

Education alone cannot eliminate wider social and economic inequalities. But evidence suggests that well-designed policies can ensure a child's prospects depend less on the circumstances of their birth.
? c | What remains strongly linked to educational outcomes in many countries? | *Family income | Height | Birth month | Eye colour | The first paragraph explains. | educational outcomes remain strongly linked to family income in many countries.
? c | When does the gap often first appear? | *Before children start school | At university | After graduation | During secondary school | The second paragraph explains. | By the time children start school, those from disadvantaged backgrounds may already lag behind
? c | What do researchers call the learning loss during long holidays? | *the summer slide | the early literacy gap | the great equaliser | the vocabulary deficit | The third paragraph explains that when low-income children lose more of what they learned during long holidays, researchers call it the "summer slide". | a phenomenon researchers call the "summer slide".
? c | What challenge do schools serving poorer communities often face regarding teachers? | *They struggle to recruit and retain staff. | They find it easier to recruit teachers than wealthy areas. | They attract more experienced staff than wealthy schools. | They receive greater funding than schools in rich areas. | The fourth paragraph notes that while schools in wealthy areas have experienced teachers, schools serving poorer communities struggle to recruit and retain staff. | schools serving poorer communities struggle to recruit and retain staff.
? c | Which intervention has shown long-term benefits? | *High-quality early childhood education | Longer summer holidays | Larger classes | Reduced funding for needy schools | The fifth paragraph says so. | High-quality early childhood education has shown long-term benefits

## The decline of local news | CO
Over the past two decades, thousands of local newspapers have closed or drastically reduced their staff. The causes are well known: advertising revenue, once the foundation of the newspaper business, has moved to online platforms, and many readers now expect news to be free.

The consequences, however, are less widely appreciated. Local newspapers do more than report events. They attend council meetings, examine public budgets and investigate local businesses and institutions. When they disappear, communities can lose their main source of information about the decisions that most directly affect their lives.

Research has begun to measure these effects. Studies in several countries have found that after local newspapers close, fewer candidates stand in local elections, voter participation falls and public borrowing costs can rise, possibly because reduced scrutiny allows inefficiency or corruption to go unnoticed.

The decline also affects social cohesion. Local news covers schools, sports teams, community events and obituaries, creating a shared sense of place. Without it, residents may rely more on national media and social networks, where local issues receive little attention and misinformation can spread easily.

Various models are being tried to fill the gap. Some newspapers have become non-profit organisations supported by donations and foundations. Others rely on reader subscriptions or membership schemes. In some countries, public funds support local reporting, though this raises questions about independence.

None of these approaches has yet replaced the lost revenue on a large scale. But the experiments reflect a growing recognition that local journalism is not merely a commercial product but a public good, essential to the functioning of democracy at the community level.
? c | What has caused many local newspapers to close? | *Advertising revenue moving online and readers expecting free news | Too many journalists | Expensive paper | A shortage of local stories | The first paragraph explains. | has moved to online platforms, and many readers now expect news to be free.
? c | What did studies find after local newspapers close? | *Fewer candidates and lower voter participation | More candidates | Lower public borrowing costs | Greater scrutiny of budgets | The third paragraph explains. | fewer candidates stand in local elections, voter participation falls
? c | How does local news coverage of community events affect residents? | *It helps create a shared sense of place. | It weakens social cohesion across the neighbourhood. | It drives residents to rely only on national media. | It accelerates the spread of local misinformation. | The fourth paragraph explains that covering schools, sports teams, community events and obituaries creates a shared sense of place. | creating a shared sense of place.
? c | What question does public funding of local reporting raise? | *independence | privatisation | advertising | commercialism | The fifth paragraph points out that using public funds to support local reporting raises questions about independence. | though this raises questions about independence.
? c | How is local journalism increasingly seen, according to the writer? | *As a public good essential to democracy | As purely a commercial product | As unnecessary | As a threat to social cohesion | The last paragraph explains. | local journalism is not merely a commercial product but a public good

## Sport and the nation | HS
Few events unite a country as powerfully as international sport. When a national team plays in a major tournament, streets empty, strangers celebrate together and flags appear on balconies. Sport has become one of the most visible expressions of national identity in the modern world.

Historians note that this connection is relatively recent. Many modern sports were codified in the nineteenth century, and international competitions grew alongside the development of nation-states and mass media. Governments soon recognised sport's potential to build national pride and project an image abroad. Hosting major events such as the Olympic Games has often been seen as a way for countries to signal their economic development and global status.

The effects can be positive. Sporting success can foster a sense of belonging and shared purpose, bringing together citizens across social, regional and ethnic divisions. National teams that include players from diverse backgrounds can challenge narrow definitions of national identity.

However, sport can also amplify division. Rivalries between nations sometimes reflect political tensions, and nationalist sentiment can turn into hostility towards opponents or even towards players whose performance is judged a failure. Athletes from minority backgrounds have at times faced abuse after defeats, revealing the conditional nature of their acceptance.

The economic case for hosting major events is also contested. Studies frequently find that the costs of new stadiums and infrastructure exceed the long-term benefits, leaving some host cities with expensive, underused facilities.

Sport, therefore, mirrors the societies in which it is played. It can express inclusive pride and solidarity, but it can also reveal underlying tensions about who truly belongs.
? c | According to historians, when did the connection between sport and nation develop? | *Relatively recently, alongside nation-states and mass media | In ancient times | Only in this century | In the Middle Ages | The second paragraph explains. | Historians note that this connection is relatively recent.
? c | Why have countries hosted major events? | *To signal economic development and global status | To reduce costs | To discourage tourism | To avoid international attention | The second paragraph explains. | a way for countries to signal their economic development and global status.
? c | What positive effect can national teams with players from diverse backgrounds have? | *They can challenge narrow definitions of national identity. | They reinforce narrow and exclusive definitions of identity. | They guarantee minority athletes never experience public abuse. | They eliminate all political tensions between rival countries. | The third paragraph states that national teams including players from diverse backgrounds can challenge narrow definitions of national identity. | can challenge narrow definitions of national identity.
? c | What do studies frequently find about the costs of hosting major events? | *They exceed the long-term benefits. | They are outweighed by long-term profits. | They guarantee stadiums stay heavily used. | They never include infrastructure spending. | The fifth paragraph notes that studies frequently find the costs of stadiums and infrastructure exceed the long-term benefits. | the costs of new stadiums and infrastructure exceed the long-term benefits
? c | What does sport mirror, according to the writer? | *The societies in which it is played | Only government policy | Nothing beyond the game | Purely commercial interests | The last paragraph explains. | Sport, therefore, mirrors the societies in which it is played.

## Machines and the future of work | WK
Predictions that machines will make human workers obsolete are not new. In the nineteenth century, textile workers destroyed mechanical looms, fearing for their livelihoods. Yet in the long run, technological change created more jobs than it destroyed, as rising productivity generated new industries and occupations.

Today, advances in artificial intelligence and robotics have revived these fears. Unlike earlier machines, which mainly replaced physical labour, modern technologies can perform cognitive tasks such as analysing documents, translating languages and diagnosing diseases from medical images. Some estimates suggest that a substantial proportion of current jobs could be significantly affected within the coming decades.

Economists, however, emphasise that automation usually transforms jobs rather than eliminating them entirely. Most occupations consist of many different tasks, only some of which can be automated. Bank tellers, for example, did not disappear when cash machines were introduced; instead, their role shifted towards customer service and sales.

The more serious concern may be distribution. Workers in routine middle-skill jobs are often most exposed, while highly skilled professionals may benefit from new tools that increase their productivity. Without intervention, technological change could widen inequality and leave many workers struggling to adapt.

This has led to calls for major investment in education and lifelong learning, enabling workers to retrain throughout their careers. Some also propose strengthening social safety nets to support those whose jobs disappear.

The future of work, in other words, is not determined by technology alone. It will depend on choices made by governments, businesses and societies about how the benefits of automation are shared.
? c | What happened in the long run after earlier technological changes? | *More jobs were created than destroyed | All workers lost their jobs | Productivity fell | No new occupations emerged | The first paragraph explains. | technological change created more jobs than it destroyed
? c | How do modern technologies differ from earlier machines? | *They can perform cognitive tasks | They only replace physical labour | They are cheaper | They cannot process text or images | The second paragraph explains. | modern technologies can perform cognitive tasks
? c | What happened to bank tellers when cash machines were introduced? | *They did not disappear; their role shifted towards customer service and sales. | They disappeared completely as cash machines took over banking. | They moved out of customer-facing roles into factory labour. | They stopped performing any tasks involving contact with clients. | The third paragraph explains that bank tellers did not disappear when cash machines arrived, as their role shifted towards customer service and sales. | Bank tellers, for example, did not disappear
? c | Which workers are often most exposed to automation? | *workers in routine middle-skill jobs | highly skilled professionals | workers shifting to customer service | government officials setting policy | The fourth paragraph states that workers in routine middle-skill jobs are often most exposed, whereas highly skilled professionals may benefit from new tools. | Workers in routine middle-skill jobs are often most exposed
? c | What will the future of work depend on, according to the writer? | *Choices about how the benefits of automation are shared | Technology alone | The weather | Banning all new machines | The last paragraph explains. | It will depend on choices made by governments, businesses and societies

## The water challenge | EN
Water covers most of the Earth's surface, yet only a tiny fraction is fresh water accessible for human use. As populations grow, cities expand and the climate changes, pressure on this limited resource is increasing. Many experts consider water scarcity one of the most serious challenges of the twenty-first century.

Agriculture accounts for the largest share of global freshwater use, mostly for irrigation. In many regions, farmers pump groundwater faster than it can be naturally replenished, causing water tables to fall. Some major rivers no longer reach the sea for parts of the year because so much water is extracted upstream.

Climate change is intensifying the problem. Rising temperatures increase evaporation, and changing rainfall patterns bring longer droughts in some areas and more intense floods in others. Glaciers that supply water to hundreds of millions of people during dry seasons are shrinking.

Scarcity is not only a matter of physical supply. In many places, the problem is economic or political: water exists but infrastructure to deliver it safely is lacking, or access is unequal. Poorer communities often pay more for water, sometimes buying it from private vendors at high prices.

Solutions exist, though they require investment and cooperation. Efficient irrigation techniques, such as drip systems, can substantially reduce agricultural use. Repairing leaking pipes can save significant amounts in cities. Treated wastewater can be reused for industry or irrigation, and some countries rely increasingly on desalination, though it is energy-intensive.

Because rivers and aquifers often cross national borders, cooperation between countries is also essential. Managing water fairly and sustainably may become one of the defining tests of international collaboration.
? c | Which sector uses the largest share of global fresh water? | *Agriculture | Industry | Households | Transport | The second paragraph says so. | Agriculture accounts for the largest share of global freshwater use
? c | How is climate change intensifying water scarcity? | *Higher evaporation and changing rainfall patterns | More glaciers forming | Less evaporation | Shorter summer droughts | The third paragraph explains. | Rising temperatures increase evaporation, and changing rainfall patterns bring longer droughts
? c | What does the text say about how much poorer communities often pay for water? | *They often pay more, sometimes buying from private vendors at high prices. | They often pay less because public delivery infrastructure is widespread. | They receive unlimited free water supplied straight from shrinking glaciers. | They pay nothing when buying drinking water from private vendors. | The fourth paragraph explains that poorer communities often pay more for water, sometimes buying it from private vendors at high prices. | Poorer communities often pay more for water
? c | What water source is energy-intensive? | *desalination | natural rainfall | drip irrigation | melting glaciers | The fifth paragraph notes that some countries increasingly rely on desalination, though the process is energy-intensive. | some countries rely increasingly on desalination, though it is energy-intensive.
? c | Why is international cooperation essential? | *Rivers and aquifers often cross national borders | Water is sold internationally | Rain falls everywhere equally | All countries lack local water | The last paragraph explains. | Because rivers and aquifers often cross national borders

## Rethinking the zoo | AN
Zoos have existed in various forms for thousands of years, but their purpose has changed considerably. Early menageries displayed exotic animals as symbols of wealth and power. Modern zoos, by contrast, typically describe their mission in terms of conservation, education and research.

Supporters point to genuine achievements. Several species that became extinct in the wild have survived thanks to breeding programmes in zoos, and some have been successfully reintroduced into their natural habitats. Zoos also fund conservation projects in the wild and contribute to scientific understanding of animal behaviour, health and reproduction. For many visitors, especially children, seeing live animals can inspire a lasting interest in wildlife.

Critics, however, question whether these benefits justify keeping animals in captivity. They note that most animals kept in zoos are not endangered and that breeding programmes often involve species chosen for their appeal to visitors rather than their conservation needs. Some animals, particularly large, wide-ranging species such as elephants and whales, may suffer in captivity, showing signs of stress or repetitive behaviour.

The educational value of zoos is also debated. While zoos claim to raise awareness, studies have produced mixed results about whether visits lead to lasting changes in knowledge or behaviour.

In response, many modern zoos have redesigned enclosures to resemble natural habitats, focused on species with genuine conservation needs and stopped keeping animals that are particularly unsuited to captivity. Some advocates argue that resources should increasingly shift towards protecting habitats in the wild.

The debate reflects a broader question: how should humans balance their fascination with wildlife against the welfare of individual animals and the survival of species?
? c | How did early menageries differ from modern zoos? | *They displayed animals as symbols of wealth and power | They focused on conservation | They released animals | They prioritised public education | The first paragraph explains. | Early menageries displayed exotic animals as symbols of wealth and power.
? c | What achievement do supporters point to? | *Some species survived through zoo breeding programmes | All zoo animals are endangered | Zoos have no costs | All captive animals remain stress-free | The second paragraph explains. | Several species that became extinct in the wild have survived thanks to breeding programmes in zoos
? c | What do critics note about the conservation status of most animals kept in zoos? | *Most of them are not endangered. | Most of them belong to endangered species. | All of them are already extinct in the wild. | None of them were chosen for visitor appeal. | The third paragraph states that critics point out most animals kept in zoos are not endangered. | most animals kept in zoos are not endangered
? c | Which large species may suffer most in captivity? | *elephants and whales | frogs and small lizards | insects and songbirds | tortoises and goldfish | The third paragraph gives elephants and whales as examples of large, wide-ranging species that may suffer in captivity. | such as elephants and whales
? c | What have many modern zoos done in response? | *Redesigned enclosures and focused on species with conservation needs | Closed permanently | Increased the number of large animals | Abandoned all breeding programmes | The fifth paragraph explains. | redesigned enclosures to resemble natural habitats, focused on species with genuine conservation needs

## A burger in every city | FD
In almost any major city in the world, it is possible to find the same burgers, fried chicken and coffee served under the same familiar logos. The global spread of fast-food chains is often cited as a symbol of globalisation and of the homogenisation of culture.

Critics argue that the expansion of these chains threatens local food traditions. Small family restaurants and street vendors may struggle to compete with the marketing power and efficiency of multinational companies. Diets high in processed food, sugar and fat have been linked to rising rates of obesity and related diseases in many countries undergoing rapid economic change.

Yet the picture is more nuanced than simple cultural replacement. Global chains frequently adapt their menus to local tastes, offering rice dishes in Asia, spicy flavours in Latin America or vegetarian options in countries where many people do not eat beef. Sociologists use the term "glocalisation" to describe this blending of global and local elements.

Moreover, the influence does not run in only one direction. Dishes once considered local specialities, such as sushi, tacos and Vietnamese pho, have themselves become global, served in cities far from their origins. In many places, a renewed interest in traditional and regional cuisine has emerged partly as a reaction to standardised fast food.

For consumers, fast-food chains offer convenience, predictability and often affordable prices, which help explain their popularity, particularly among young urban populations.

Ultimately, the globalisation of food reflects broader patterns of cultural exchange. It brings both opportunities for diversity and risks of uniformity, and the outcome depends partly on how communities value and support their own culinary traditions.
? c | What do critics say fast-food chains threaten? | *Local food traditions | Global trade | Tourism | Standardised global branding | The second paragraph explains. | the expansion of these chains threatens local food traditions.
? c | What term describes blending global and local elements? | *glocalisation | homogenisation | standardisation | urbanisation | The third paragraph states that sociologists use the term "glocalisation" to describe blending global and local elements. | Sociologists use the term "glocalisation"
? c | How do global chains often adapt? | *By changing menus to local tastes | By lowering prices only | By closing local branches | By removing familiar logos | The third paragraph explains. | Global chains frequently adapt their menus to local tastes
? c | What has happened to local specialities such as sushi, tacos and Vietnamese pho? | *They have become global, served far from their origins. | They have disappeared due to multinational chains. | They remain unavailable outside their countries of origin. | They are served exclusively in small family kitchens. | The fourth paragraph explains that once-local specialities such as sushi, tacos and Vietnamese pho have become global and are served far from their origins. | Dishes once considered local specialities, such as sushi, tacos and Vietnamese pho, have themselves become global
? c | What does the outcome of food globalisation partly depend on? | *How communities value their own culinary traditions | The size of restaurants | Government advertising | The age of international chains | The last paragraph explains. | the outcome depends partly on how communities value and support their own culinary traditions.

## Designing happier cities | PT
Urban planners have traditionally focused on practical concerns: housing enough people, moving traffic efficiently and providing essential services. Increasingly, however, researchers and designers are asking a different question: how can cities make people happier?

Evidence suggests that the design of urban environments significantly affects wellbeing. Access to green spaces is one of the most consistent findings. People living near parks report lower stress and better mental health, and even brief exposure to trees and water appears to have restorative effects.

Social connection is another key factor. Neighbourhoods with lively streets, small shops, benches and public squares encourage spontaneous encounters between residents. By contrast, environments dominated by highways and large car parks can discourage walking and isolate people from one another. Some research suggests that long commutes are among the most consistently unpleasant parts of people's days, which strengthens the case for compact, mixed-use neighbourhoods where homes, workplaces and services are close together.

Noise, pollution and a sense of insecurity also undermine wellbeing. Narrower streets, slower traffic and good lighting can make public spaces feel safer and more inviting.

Critics caution that happiness is shaped by many factors beyond design, including income, employment and relationships, and that improvements to neighbourhoods can raise property prices, potentially displacing the residents they were intended to benefit.

Nevertheless, a growing number of cities now consider wellbeing explicitly in planning decisions, measuring not only economic output but also residents' satisfaction, health and sense of community. The underlying idea is simple but powerful: cities should be designed around the needs of people rather than vehicles.
? c | What have urban planners traditionally focused on? | *Practical concerns like housing and traffic | Happiness only | Art and culture | Wellbeing surveys | The first paragraph explains. | Urban planners have traditionally focused on practical concerns
? c | Which finding about green spaces is described as consistent? | *People near parks report lower stress | Parks increase noise | Parks reduce property values | Green areas harm mental health | The second paragraph explains. | People living near parks report lower stress and better mental health
? c | What does some research suggest about long commutes? | *They are among the most consistently unpleasant parts of people's days. | They are among the most consistently pleasant parts of people's days. | They encourage spontaneous encounters between local neighbours. | They strengthen the case for spreading homes far from workplaces. | The third paragraph notes that research suggests long commutes are among the most consistently unpleasant parts of people's days. | long commutes are among the most consistently unpleasant parts of people's days
? c | What can neighbourhood improvements raise, potentially displacing residents? | *property prices | traffic speeds | noise levels | commute times | The fifth paragraph cautions that improvements to neighbourhoods can raise property prices, potentially displacing the residents they were meant to benefit. | improvements to neighbourhoods can raise property prices
? c | What is the underlying idea of wellbeing-focused planning? | *Cities should be designed around people rather than vehicles | Cities should grow as fast as possible | Cars should have priority | Homes should lie far from workplaces | The last paragraph explains. | cities should be designed around the needs of people rather than vehicles.

## The unreliable witness | HE
We tend to think of memory as a recording device that stores experiences accurately, ready to be replayed. Decades of psychological research suggest otherwise. Memory is reconstructive: each time we recall an event, we rebuild it from fragments, filling gaps with expectations, general knowledge and information acquired later.

This process is usually efficient, but it makes memory vulnerable to distortion. In a series of influential experiments, participants watched videos of car accidents and were later asked how fast the cars were going when they "smashed" or "hit" each other. Those who heard the word "smashed" estimated higher speeds and were more likely to report seeing broken glass, although there was none in the video.

Researchers have even shown that it is possible to create memories of events that never occurred. When participants were repeatedly encouraged to imagine a childhood experience, such as being lost in a shopping centre, a significant minority came to believe it had really happened.

These findings have important implications for the legal system. Eyewitness testimony can be highly persuasive in court, yet studies of wrongful convictions later overturned through DNA evidence have found that mistaken eyewitness identification was a contributing factor in many cases. Stress, the presence of a weapon and leading questions from investigators can all reduce accuracy.

In response, some police forces have changed procedures, for example by ensuring that the officer conducting an identification does not know which person is the suspect, and by recording witnesses' confidence immediately.

None of this means memory is generally worthless. But it does suggest that confidence and accuracy are not the same, and that even vivid memories should be treated with caution.
? c | How does research describe memory? | *As reconstructive | As an exact recording | As permanent and unchanging | As immune to outside influence | The first paragraph explains. | Memory is reconstructive
? c | What happened to participants who heard the word "smashed"? | *They estimated higher speeds and some recalled broken glass | They remembered less | They refused to answer | They gave lower speed estimates | The second paragraph explains. | Those who heard the word "smashed" estimated higher speeds
? c | What have researchers demonstrated about false memories? | *It is possible to create memories of events that never occurred. | Memory stores every experience like a flawless recording device. | People never believe imagined childhood events actually took place. | Vivid memories are always completely accurate and reliable. | The third paragraph states that researchers have shown it is possible to create memories of events that never occurred. | it is possible to create memories of events that never occurred.
? c | What evidence overturned many wrongful convictions? | *DNA evidence | eyewitness testimony | leading questions | witness confidence | The fourth paragraph notes that studies examined wrongful convictions that were later overturned through DNA evidence. | wrongful convictions later overturned through DNA evidence
? c | What does the writer conclude about confidence and accuracy? | *They are not the same | They are always linked | Confidence guarantees accuracy | Vivid memories require no caution | The last paragraph explains. | it does suggest that confidence and accuracy are not the same
"""

PASSAGES["C1"] += """
## Can money buy happiness? | MS
For decades, governments have measured national progress primarily through economic growth. A rising gross domestic product has been treated as evidence that citizens' lives are improving. Yet a growing number of economists and psychologists question whether income is a reliable measure of wellbeing.

Research presents a nuanced picture. Within countries, richer people tend to report higher life satisfaction than poorer people, particularly when incomes are low and additional money helps meet basic needs such as food, housing and healthcare. However, as incomes rise, each additional increase appears to contribute less to happiness. Some studies suggest that beyond a certain level, extra income has only a modest effect on day-to-day emotional wellbeing.

Over time, the relationship becomes even more puzzling. In several wealthy countries, average incomes have increased substantially over recent decades, while reported happiness has remained relatively stable. One explanation is that people compare themselves with others; if everyone becomes richer, relative position changes little. Another is adaptation: people quickly become accustomed to higher living standards, and new possessions soon lose their power to delight.

Other factors appear to matter greatly. Strong relationships, good health, meaningful work, trust in institutions and a sense of control over one's life are consistently associated with wellbeing. Unemployment, loneliness and long commutes are associated with lower satisfaction, often more strongly than differences in income.

In response, some countries have begun to supplement economic indicators with measures of wellbeing, using surveys to assess life satisfaction, health and social connection. Critics warn that happiness is difficult to measure and could be used to justify neglecting material needs. Supporters argue that such measures encourage policies focused on what people actually value.
? c | When does additional money help happiness most? | *When incomes are low and basic needs are unmet | When people are already rich | Never | When everyone's income rises together | The second paragraph explains. | particularly when incomes are low and additional money helps meet basic needs
? c | What has happened in several wealthy countries over recent decades? | *Incomes rose while reported happiness stayed stable | Happiness doubled | Incomes fell | Reported happiness fell sharply | The third paragraph explains. | average incomes have increased substantially over recent decades, while reported happiness has remained relatively stable.
? c | What is the term for people quickly becoming used to higher living standards? | *adaptation | relative position | economic growth | life satisfaction | The third paragraph uses the term "adaptation" to explain how people quickly become accustomed to higher living standards. | Another is adaptation
? c | According to the text, how is loneliness linked to life satisfaction? | *It is associated with lower satisfaction. | It is consistently linked to higher satisfaction. | It affects satisfaction less than small income rises. | It can always be solved by buying new possessions. | The fourth paragraph states that unemployment, loneliness and long commutes are associated with lower life satisfaction. | Unemployment, loneliness and long commutes are associated with lower satisfaction
? c | What do critics warn about wellbeing measures? | *Happiness is difficult to measure and could justify neglecting material needs | They are too cheap | They are already perfect | They replace all economic indicators | The last paragraph explains. | Critics warn that happiness is difficult to measure and could be used to justify neglecting material needs.

## The quiet decline of insects | AN
Insects rarely attract the attention given to large, charismatic animals such as tigers or whales. Yet they are among the most important organisms on the planet. They pollinate crops and wild plants, recycle nutrients, control pests and form the basis of food chains for birds, fish and mammals.

In recent years, a series of studies has suggested that insect populations in many regions are declining. Some long-term surveys have recorded dramatic falls in the total mass of flying insects in protected areas. Researchers caution, however, that data are uneven: long-term records exist mainly for parts of Europe and North America, and trends vary between species and places. Some insects are thriving, while others are disappearing.

The causes are multiple and interconnected. The conversion of natural habitats into farmland and urban areas removes the plants and nesting sites insects depend on. Intensive agriculture often involves pesticides, some of which harm beneficial insects as well as pests. Climate change alters temperatures and the timing of seasons, and artificial light at night disrupts the behaviour of many nocturnal species.

The consequences could be far-reaching. A large share of crops depends at least partly on animal pollination, and declines in pollinators could affect food production and prices. Birds that feed on insects are also likely to suffer.

Encouragingly, insect populations can recover relatively quickly when conditions improve, because many species reproduce rapidly. Measures such as planting native flowers, reducing pesticide use, leaving areas of gardens and farmland less tidy and protecting habitats can make a significant difference. Scientists emphasise that better monitoring is also needed to understand where and why declines are occurring.
? c | Why are insects described as important? | *They pollinate plants, recycle nutrients and support food chains | They are large and charismatic | They are easy to study | They attract widespread public attention | The first paragraph explains. | They pollinate crops and wild plants, recycle nutrients, control pests and form the basis of food chains
? c | What do researchers caution about the data? | *Long-term records exist mainly for parts of Europe and North America | The data are complete everywhere | Insects are increasing everywhere | Trends are identical across species | The second paragraph explains. | long-term records exist mainly for parts of Europe and North America
? c | What does the text note about trends across different insect species? | *Some insects are thriving, while others are disappearing. | Every insect species is declining at the exact same speed. | Long-term insect surveys cover all continents equally well. | Insect populations can never recover even in better conditions. | The second paragraph notes that trends vary across species and places, with some insects thriving while others disappear. | Some insects are thriving, while others are disappearing.
? c | What at night disrupts many nocturnal species? | *artificial light | native flowers | animal pollination | untidy gardens | The third paragraph states that artificial light at night disrupts the behaviour of many nocturnal insect species. | artificial light at night disrupts the behaviour of many nocturnal species.
? c | Why can insect populations recover relatively quickly? | *Many species reproduce rapidly | Insects never die | Pesticides help them | Artificial lighting boosts their growth | The last paragraph explains. | because many species reproduce rapidly.

## The science of persuasion | CO
Advertisers, politicians, salespeople and fundraisers all share a common goal: to persuade people to think or act in particular ways. Psychological research has identified several principles that make persuasion more effective, many of which operate largely outside our conscious awareness.

One is reciprocity. People feel obliged to return favours, even small ones. Charities that include a small gift with a request for donations often receive more money, and customers who receive a free sample may feel inclined to buy.

Another is social proof. When people are uncertain, they look at what others are doing. Messages stating that most guests reuse their hotel towels have been found to increase towel reuse more than messages about environmental benefits alone.

Authority also plays a role. People are more likely to follow advice from individuals perceived as experts, which is why advertisements often feature doctors or scientists. Scarcity is similarly powerful: products described as limited or available for a short time appear more desirable.

Commitment and consistency form a further principle. Once people have made a small commitment, such as signing a petition, they are more likely to agree to larger requests that seem consistent with it.

These principles can be used ethically, for example to encourage healthier behaviour or charitable giving. But they can also be exploited, creating artificial urgency or false impressions of popularity. Understanding them can help people recognise when they are being influenced and make more deliberate decisions. As one researcher noted, the goal is not to become immune to persuasion, which is part of normal social life, but to ensure that our choices genuinely reflect our own interests.
? c | What principle describes feeling obliged to return favours? | *reciprocity | social proof | authority | scarcity | The second paragraph identifies reciprocity as the principle that people feel obliged to return favours, even small ones. | One is reciprocity.
? c | What increased towel reuse in hotels more effectively? | *Messages that most guests reuse their towels | Messages about environmental benefits alone | Free towels | Threats of extra laundry fees | The third paragraph explains. | Messages stating that most guests reuse their hotel towels have been found to increase towel reuse
? c | Why do advertisements often feature doctors or scientists? | *People follow advice from perceived experts | Doctors are cheap to hire | It is required by law | Viewers reject specialist opinions | The fourth paragraph explains. | People are more likely to follow advice from individuals perceived as experts
? c | How does making a small commitment affect people's response to larger consistent requests? | *They are more likely to agree to larger requests. | They are less likely to agree to larger requests. | They become completely immune to any further persuasion. | They immediately reject any request tied to earlier actions. | The fifth paragraph explains that once people make a small commitment, such as signing a petition, they are more likely to agree to larger consistent requests. | they are more likely to agree to larger requests
? c | According to the researcher, what is the goal? | *Ensuring choices reflect our own interests | Becoming immune to persuasion | Never trusting anyone | Eliminating persuasion from daily life | The last paragraph explains. | to ensure that our choices genuinely reflect our own interests.

## Opening up science | ED
Much scientific research is funded by the public, through government grants and universities. Yet for decades, the results have often been published in journals that charge high subscription fees, making them inaccessible to many researchers, teachers, journalists and members of the public. The open science movement seeks to change this.

At its core, open science aims to make research publications, data and methods freely available. Open access journals allow anyone to read articles without payment. Researchers increasingly share their raw data and computer code, enabling others to check their findings or use the data for new studies.

Supporters argue that openness accelerates progress. When data are shared, scientists can build on each other's work more quickly and avoid duplicating experiments. During major public health emergencies, the rapid sharing of genetic data and early results has allowed researchers around the world to collaborate at unprecedented speed.

Openness may also strengthen reliability. In several fields, attempts to reproduce published results have failed surprisingly often. Making data and methods available allows independent researchers to identify errors, and the practice of registering study plans in advance discourages selective reporting of positive results.

However, the transition raises challenges. Many open access journals cover their costs by charging authors fees, which can be prohibitive for researchers in poorer countries or less well-funded fields. Sharing data involving human participants requires careful protection of privacy. Some researchers also worry that others may benefit from data they spent years collecting without receiving appropriate credit.

Despite these difficulties, funding agencies increasingly require the research they support to be openly available, suggesting that open science is becoming the norm rather than the exception.
? c | Why were many research results inaccessible? | *Journals charged high subscription fees | They were secret | They were not written down | Scientists rarely published articles | The first paragraph explains. | published in journals that charge high subscription fees
? c | What does open science aim to make freely available? | *Publications, data and methods | Only equipment | Only funding | Only laboratory buildings | The second paragraph explains. | open science aims to make research publications, data and methods freely available.
? c | What has happened in several fields when researchers attempted to reproduce published results? | *Attempts have failed surprisingly often. | Such attempts have always succeeded without fail. | Independent researchers are forbidden from checking raw data. | Registering study plans has encouraged selective reporting. | The fourth paragraph states that attempts to reproduce published results in several fields have failed surprisingly often. | attempts to reproduce published results have failed surprisingly often.
? c | Who may find author fees prohibitive? | *researchers in poorer countries or less well-funded fields | publishers running expensive subscription-based journals | readers accessing free open-access articles online | agencies requiring open sharing of funded studies | The fifth paragraph notes that author fees charged by many open-access journals can be prohibitive for researchers in poorer countries or less well-funded fields. | can be prohibitive for researchers in poorer countries or less well-funded fields.
? c | What suggests open science is becoming the norm? | *Funding agencies increasingly require open availability | Journals are closing | Scientists refuse to share | Author fees have disappeared completely | The last paragraph explains. | funding agencies increasingly require the research they support to be openly available

## Watching the smart city | TE
Across the world, cities are installing networks of sensors, cameras and data systems to manage traffic, energy, waste and public safety more efficiently. These so-called smart cities promise cleaner air, shorter journeys and better services. Traffic lights can adjust to real-time congestion, bins can signal when they need emptying and streetlights can dim when streets are empty.

The benefits can be substantial. Data on traffic flows can help planners redesign dangerous junctions, and monitoring of water networks can detect leaks quickly. In some cities, smart systems have reduced energy consumption and response times for emergency services.

However, the same technologies raise serious concerns about privacy and surveillance. Cameras equipped with facial recognition can identify individuals in public spaces, and data from transport cards, phones and sensors can reveal detailed patterns of people's movements. Critics warn that such information could be misused by authorities to monitor protesters or by companies to target advertising.

There are also questions about control. Smart city projects are often developed in partnership with large technology companies. Citizens may not know what data is collected, how long it is stored or who has access to it. If critical infrastructure depends on systems owned by private firms, cities may become dependent on those companies.

Several cities have responded by adopting principles of data governance. These include collecting only the data necessary for a specific purpose, anonymising information where possible, publishing details of how systems work and involving residents in decisions. Some have banned facial recognition by public agencies altogether.

The debate highlights a broader point: technology can make cities more efficient, but whether it makes them better places to live depends on democratic choices about how it is used.
? c | What can smart traffic lights do? | *Adjust to real-time congestion | Issue fines automatically | Turn off at night | Detect underground water leaks | The first paragraph explains. | Traffic lights can adjust to real-time congestion
? c | What privacy concern do critics raise? | *Data could reveal detailed patterns of movement and be misused | Sensors are too expensive | Cameras break easily | Authorities cannot access sensor records | The third paragraph explains. | can reveal detailed patterns of people's movements.
? c | How much do citizens typically know about the data collected in smart cities? | *They may not know what data is collected, stored or shared. | They always know exactly what data is collected about them. | They personally manage every sensor owned by private firms. | They receive full access to every private company's database. | The fourth paragraph warns that citizens may not know what data is collected, how long it is stored or who has access to it. | Citizens may not know what data is collected
? c | What have some cities banned public agencies from using? | *facial recognition | traffic lights | smart streetlights | water leak sensors | The fifth paragraph states that some cities have banned public agencies from using facial recognition altogether. | Some have banned facial recognition by public agencies altogether.
? c | According to the writer, what determines whether technology makes cities better? | *Democratic choices about its use | The number of sensors | Private companies alone | Commercial advertising budgets | The last paragraph explains. | depends on democratic choices about how it is used.

## Small loans, big hopes | MS
For much of history, people living in poverty have had little access to formal banking. Without collateral or credit histories, they could not obtain loans from banks and often relied on informal moneylenders who charged extremely high interest rates. In the late twentieth century, microfinance emerged as a potential solution.

Microfinance institutions provide small loans, often to women, to start or expand small businesses such as tailoring, food stalls or livestock farming. Many programmes rely on group lending, in which borrowers form small groups and share responsibility for repayment. Social pressure and mutual support within the group help ensure high repayment rates, even without collateral.

Early enthusiasm was enormous. Microfinance was celebrated as a way to lift millions out of poverty while remaining financially sustainable, and its pioneers received international recognition.

Subsequent research, however, has produced more modest conclusions. Several rigorous studies comparing communities with and without access to microloans found that, while borrowers often invested in businesses and gained flexibility in managing their finances, average increases in income and consumption were small. Microfinance did not, on its own, transform the lives of most borrowers.

Problems have also emerged. In some regions, rapid commercial expansion led to over-indebtedness, with borrowers taking multiple loans to repay earlier ones. High interest rates charged by some lenders attracted criticism.

Nevertheless, microfinance has had important benefits. Access to savings accounts and insurance can help poor households cope with emergencies, and some evidence suggests that financial services can strengthen women's economic independence. Many experts now view microfinance as one useful tool among many, rather than a cure for poverty.
? c | Why could people in poverty not get bank loans? | *They lacked collateral and credit histories | Banks were closed | They didn't want loans | They already held large savings | The first paragraph explains. | Without collateral or credit histories, they could not obtain loans from banks
? c | What lending model has borrowers share responsibility in groups? | *group lending | informal moneylending | collateral banking | emergency insurance | The second paragraph explains that many microfinance programmes rely on group lending, in which small groups of borrowers share responsibility for repayment. | Many programmes rely on group lending
? c | What did rigorous studies find about average income increases? | *They were small | They were enormous | Incomes fell sharply | Borrowers stopped investing in businesses | The fourth paragraph explains. | average increases in income and consumption were small.
? c | What problem emerged in some regions after rapid commercial expansion of microfinance? | *Over-indebtedness, with borrowers taking multiple loans to repay earlier ones. | Borrowers refused to take out more than a single tiny loan. | Every microloan instantly transformed borrowers' incomes dramatically. | All commercial lenders stopped charging interest across poor regions. | The fifth paragraph notes that in some regions, rapid commercial expansion led to over-indebtedness as borrowers took multiple loans to repay earlier ones. | rapid commercial expansion led to over-indebtedness
? c | How do many experts now view microfinance? | *As one useful tool among many | As a cure for poverty | As completely useless | As free from all financial risks | The last paragraph explains. | as one useful tool among many, rather than a cure for poverty.

## A tired society | HE
Sleep is often the first thing people sacrifice when life becomes busy. Long working hours, commuting, family responsibilities and evening screen use all compete with time in bed. Surveys in many countries suggest that a substantial proportion of adults regularly sleep less than the seven hours that health experts generally recommend.

The consequences extend far beyond feeling tired. Research has linked chronic sleep deprivation to a range of health problems, including obesity, diabetes, cardiovascular disease and weakened immunity. Sleep also plays a vital role in mental health and cognitive function. During sleep, the brain consolidates memories and clears metabolic waste, and insufficient sleep impairs attention, judgement and emotional regulation.

The effects are not only individual. Tired workers are less productive and more prone to errors, and drowsy driving contributes to a significant number of road accidents. Some economic analyses estimate that insufficient sleep costs countries considerable sums in lost productivity.

Part of the problem is cultural. In many workplaces, long hours and constant availability are associated with commitment, while sleep may be seen as a sign of weakness. Technology has blurred the boundaries between work and home, with emails and messages arriving late at night.

Changing this requires action at multiple levels. Individuals can adopt consistent sleep schedules, limit caffeine later in the day and reduce exposure to bright screens before bed. Employers can discourage out-of-hours communication and offer flexible working. Some health experts argue that sleep should be treated as a public health priority, alongside nutrition and exercise, rather than as a luxury.
? c | How many hours of sleep do health experts generally recommend? | *seven hours | five hours | eleven hours | thirteen hours | The first paragraph states that health experts generally recommend seven hours of sleep. | less than the seven hours that health experts generally recommend.
? c | Which health problems has chronic sleep deprivation been linked to? | *Obesity, diabetes and cardiovascular disease | Broken bones | Better immunity | Sharper daytime judgement | The second paragraph explains. | including obesity, diabetes, cardiovascular disease and weakened immunity.
? c | What does the brain do during sleep? | *Consolidates memories and clears metabolic waste | Stops working completely | Produces more stress | Erases recent memories | The second paragraph explains. | the brain consolidates memories and clears metabolic waste
? c | How is sleep often viewed in many workplace cultures? | *It may be seen as a sign of weakness. | It is universally treated as a public health priority. | It is widely admired as the clearest proof of commitment. | It is protected by banning all late-night work messages. | The fourth paragraph explains that in workplaces where long hours signal commitment, sleep may be seen as a sign of weakness. | sleep may be seen as a sign of weakness.
? c | How do some health experts argue sleep should be treated? | *As a public health priority | As a luxury | As a private matter only | As a sign of personal weakness | The last paragraph explains. | sleep should be treated as a public health priority

## Letting nature return | EN
For much of the twentieth century, conservation focused on protecting particular species and carefully managing habitats. In recent decades, a different approach has gained popularity: rewilding. Instead of intensively managing landscapes, rewilding aims to restore natural processes and allow ecosystems to regulate themselves.

Rewilding projects take many forms. Some involve reintroducing species that have disappeared from an area, such as beavers, wolves or bison. Others focus on removing dams so rivers can flow freely, allowing farmland to return to forest, or reconnecting fragmented habitats.

Supporters point to striking results. Beavers, for example, build dams that slow water flow, create wetlands and reduce flooding downstream, while providing habitats for many other species. In some areas, the return of large predators has altered the behaviour of grazing animals, allowing vegetation to recover.

Rewilding also promises benefits for people. Restored wetlands and forests can store carbon, improve water quality and attract nature tourism, providing new economic opportunities for rural communities.

However, rewilding is controversial. Farmers worry about predators attacking livestock and about losing productive land. Some communities feel that rewilding projects are imposed by outsiders who do not depend on the land for their livelihoods. Scientists also debate how far ecosystems can return to a "natural" state, given that landscapes have been shaped by humans for thousands of years and the climate is changing.

Successful projects increasingly emphasise collaboration with local communities, compensation for losses and clear long-term goals. Rewilding, its advocates argue, is not about excluding people from nature but about creating landscapes where both can thrive.
? c | What does rewilding aim to do? | *Restore natural processes so ecosystems regulate themselves | Manage every species closely | Build more farms | Build new river dams | The first paragraph explains. | rewilding aims to restore natural processes and allow ecosystems to regulate themselves.
? c | How do beavers help reduce flooding? | *Their dams slow water flow and create wetlands | They drink a lot of water | They remove trees from rivers | They drain nearby wetlands | The third paragraph explains. | build dams that slow water flow, create wetlands and reduce flooding downstream
? c | What benefit of restored wetlands and forests does the text mention? | *They can store carbon. | They worsen flooding downstream. | They reduce rural water quality. | They drive away nature tourism. | The fourth paragraph states that restored wetlands and forests can store carbon, improve water quality and attract nature tourism. | Restored wetlands and forests can store carbon
? c | What do farmers worry about regarding predators? | *predators attacking livestock | predators building river dams | predators driving away tourists | predators ruining water quality | The fifth paragraph mentions that farmers worry about predators attacking their livestock as well as losing productive land. | Farmers worry about predators attacking livestock
? c | What do successful projects increasingly emphasise? | *Collaboration with local communities | Excluding people from nature | Removing all farms | Refusing compensation for losses | The last paragraph explains. | Successful projects increasingly emphasise collaboration with local communities

## Reading our genes | HE
A few decades ago, sequencing a single human genome required years of work and enormous sums of money. Today, consumers can send a saliva sample to a company and receive information about their ancestry and certain genetic health risks within weeks, often for a modest fee.

Genetic testing offers real benefits. For people with a family history of certain conditions, tests can identify inherited risks, allowing earlier screening and preventive measures. Genetic information can also help doctors choose medications more likely to work for a particular patient, an approach known as personalised medicine.

However, the growth of genetic testing raises complex questions. Many conditions are influenced by numerous genes as well as lifestyle and environmental factors. A test may indicate a slightly increased risk without providing clear guidance, leading to anxiety or false reassurance. Without professional interpretation, consumers may misunderstand results.

Privacy is another major concern. Genetic data is uniquely personal and also reveals information about relatives, who have not consented to testing. Questions arise about how companies store data, whether they share it with researchers or other organisations, and how it could be used by insurers or employers. Some countries have introduced laws preventing genetic discrimination, but protections vary considerably.

There are also ethical dilemmas within families. Should people be told about genetic risks for which no treatment exists? Should parents test children for conditions that may only appear in adulthood?

Experts generally recommend that people consider these issues before testing, read privacy policies carefully and seek advice from genetic counsellors, who can help interpret results and support individuals in making informed decisions.
? c | How has genetic testing changed over recent decades? | *It has become fast and relatively cheap | It has become slower | It is now illegal | It still costs enormous sums | The first paragraph explains. | consumers can send a saliva sample to a company
? c | What is the approach of choosing medications based on genetics called? | *personalised medicine | genetic counselling | genetic discrimination | genome sequencing | The second paragraph defines personalised medicine as using genetic information to help doctors choose medications more likely to work for a patient. | an approach known as personalised medicine.
? c | Why might test results cause anxiety or false reassurance? | *Many conditions depend on many genes and lifestyle factors | Tests are always wrong | Doctors refuse to explain them | Results always offer clear treatment | The third paragraph explains. | Many conditions are influenced by numerous genes as well as lifestyle and environmental factors.
? c | Who does a person's genetic data reveal information about? | *Both the person tested and their relatives. | Only the individual who provided the saliva sample. | Only employers and insurance companies in that country. | Neither the person tested nor any biological relatives. | The fourth paragraph explains that genetic data is uniquely personal and also reveals information about relatives who have not consented to testing. | also reveals information about relatives
? c | Who can help interpret results, according to experts? | *Genetic counsellors | Insurance companies | Employers | Distant relatives | The last paragraph explains. | seek advice from genetic counsellors

## Meat without animals | FD
Global demand for meat continues to rise as populations grow and incomes increase. Yet livestock farming has a substantial environmental footprint, using large areas of land and water and contributing significantly to greenhouse gas emissions. It also raises concerns about animal welfare. In response, scientists and companies are developing alternatives, including meat grown from animal cells.

Cultivated meat is produced by taking a small sample of cells from an animal and growing them in nutrient-rich conditions in large containers called bioreactors. The cells multiply and can be formed into products such as minced meat or chicken pieces. Because no animals need to be raised and slaughtered, supporters believe the technology could dramatically reduce land use and animal suffering.

Several challenges remain, however. Producing cultivated meat at scale is technically difficult and currently expensive. The process requires significant energy, and its environmental benefits depend heavily on whether that energy comes from renewable sources. Some life-cycle analyses suggest that, if powered by fossil fuels, cultivated meat could have a larger climate impact than some conventional meat.

Recreating the texture and flavour of whole cuts, such as steak, is particularly challenging, because these involve complex structures of muscle, fat and connective tissue.

Consumer acceptance is also uncertain. Surveys show mixed attitudes: some people are enthusiastic, while others are uneasy about eating food produced in laboratories or doubt that it is natural.

Regulators in a few countries have approved the sale of cultivated meat products. Many experts see it as one part of a broader transition that may also include plant-based alternatives and reduced meat consumption, rather than a single solution.
? c | What is cultivated meat grown in? | *Bioreactors | Fields | Greenhouses | Barns | The second paragraph explains. | in large containers called bioreactors.
? c | What do supporters believe the technology could reduce? | *Land use and animal suffering | The price of vegetables | Water in rivers | Industrial electricity consumption | The second paragraph explains. | could dramatically reduce land use and animal suffering.
? c | What do some life-cycle analyses suggest if cultivated meat production is powered by fossil fuels? | *It could have a larger climate impact than some conventional meat. | It would eliminate all greenhouse gas emissions immediately. | It would always have a smaller impact than plant-based diets. | It would require much less energy than traditional livestock farming. | The third paragraph notes that because cultivated meat requires significant energy, powering it with fossil fuels could give it a larger climate impact than some conventional meat. | if powered by fossil fuels, cultivated meat could have a larger climate impact than some conventional meat.
? c | Why are whole cuts like steak particularly challenging? | *They involve complex structures of muscle, fat and connective tissue. | Animal cells cannot multiply inside large industrial bioreactors. | No regulator in any country permits cultivated meat sales. | Consumers refuse to consider eating minced meat or chicken pieces. | The fourth paragraph explains that recreating whole cuts like steak is challenging because they involve complex structures of muscle, fat and connective tissue. | these involve complex structures of muscle, fat and connective tissue.
? c | How do many experts see cultivated meat? | *As one part of a broader transition | As the only solution | As a failure | As a purely plant-based food | The last paragraph explains. | as one part of a broader transition

## Cities of newcomers | PT
Cities have always been shaped by migration. Throughout history, people have moved from the countryside to urban centres, and from one country to another, in search of work, safety and opportunity. Today, many of the world's largest cities have significant populations born elsewhere.

Migrants contribute to urban life in many ways. They fill labour shortages in sectors such as healthcare, construction, hospitality and agriculture, and they are often more likely than native-born residents to start businesses. Neighbourhoods shaped by migration frequently become centres of cultural exchange, known for their restaurants, markets and festivals.

Migration also creates challenges. Rapid population growth can strain housing, schools and public services. Newcomers may face language barriers, discrimination and difficulties in having their qualifications recognised, which can force skilled professionals into low-paid work. In some cities, migrants become concentrated in poorer neighbourhoods with limited opportunities.

Public attitudes vary widely and can be shaped by economic conditions, media coverage and political debate. Research suggests that direct contact between different groups, through workplaces, schools and community activities, tends to reduce prejudice.

Many cities have developed integration policies. These include language classes, programmes to recognise foreign qualifications, support for migrant entrepreneurs and efforts to ensure fair access to housing. Some cities also involve migrant communities directly in local decision-making.

Integration is increasingly understood as a two-way process. It requires newcomers to adapt to their new society, but also requires that society to adjust, ensuring that institutions are accessible and that diversity is recognised as a source of strength rather than a threat.
? c | In which sectors do migrants often fill labour shortages? | *Healthcare, construction, hospitality and agriculture | Only technology | Only government | Only finance | The second paragraph lists them. | such as healthcare, construction, hospitality and agriculture
? c | Why may skilled migrants end up in low-paid work? | *Their qualifications may not be recognised | They prefer it | They lack experience | They hold no formal qualifications | The third paragraph explains. | difficulties in having their qualifications recognised, which can force skilled professionals into low-paid work.
? c | What does research suggest about the effect of direct contact between different groups? | *It tends to reduce prejudice. | It tends to increase prejudice. | It blocks newcomers from learning local languages. | It has no effect on public attitudes. | The fourth paragraph states that research suggests direct contact between different groups tends to reduce prejudice. | tends to reduce prejudice.
? c | Which integration policy is mentioned in the text? | *language classes | restrictions on foreign restaurants | bans on migrant-owned businesses | closures of local public schools | The fifth paragraph lists language classes alongside recognising foreign qualifications, supporting migrant entrepreneurs and fair housing access as integration policies. | These include language classes, programmes to recognise foreign qualifications
? c | How is integration increasingly understood? | *As a two-way process | As the newcomers' job alone | As unnecessary | As a threat to society | The last paragraph explains. | Integration is increasingly understood as a two-way process.

## Does homework help? | ED
Few aspects of school life generate as much debate among parents, teachers and students as homework. Supporters argue that it reinforces learning, develops independent study skills and allows parents to see what their children are learning. Critics argue that it causes stress, reduces time for play and family life, and widens inequality.

Research suggests that the answer depends heavily on age. For secondary school students, moderate amounts of homework are generally associated with higher achievement, although the benefits appear to diminish beyond a certain point. For younger children, the evidence of academic benefit is much weaker. Some researchers argue that in primary school, reading for pleasure and play may be more valuable than worksheets.

The type of homework also matters. Tasks that are meaningful, clearly linked to classroom learning and appropriately challenging appear more effective than repetitive exercises assigned out of habit. Feedback is important too: homework that is never checked or discussed may do little to improve learning.

Homework can also reinforce inequality. Students from wealthier families often have quiet places to study, access to technology and parents able to help, while others may care for siblings, work part-time or lack internet access. When homework counts heavily towards grades, these differences can affect results.

Some schools have responded by reducing homework, especially for younger pupils, or by providing supervised study time at school. Others have shifted to "flipped" approaches, in which students watch short explanations at home and practise skills in class with teacher support.

Most researchers conclude that the question is not whether homework is good or bad, but how much, what kind and for whom.
? c | According to research, what does the effect of homework depend heavily on? | *Age | The colour of the paper | The time of year | The price of textbooks | The second paragraph explains. | Research suggests that the answer depends heavily on age.
? c | What may be more valuable than worksheets in primary school? | *Reading for pleasure and play | More exams | Longer school days | Repetitive exercises | The second paragraph explains. | reading for pleasure and play may be more valuable than worksheets.
? c | What does the text say about homework that is never checked or discussed? | *It may do little to improve learning. | It produces the strongest academic gains. | It is more effective than regular teacher feedback. | It closes achievement gaps for low-income pupils. | The third paragraph stresses the importance of feedback, noting that homework that is never checked or discussed may do little to improve learning. | homework that is never checked or discussed may do little to improve learning.
? c | What approach has students watch explanations at home and practise in class? | *the flipped approach | the supervised study approach | the repetitive worksheet approach | the reading-for-pleasure approach | The fifth paragraph describes "flipped" approaches, in which students watch short explanations at home and practise skills in class with teacher support. | Others have shifted to "flipped" approaches
? c | What do most researchers conclude? | *The question is how much, what kind and for whom | Homework should be banned | Homework always helps | Homework reduces social inequality | The last paragraph explains. | how much, what kind and for whom.

## Switching off | TE
For many people, the smartphone is the first thing they check in the morning and the last thing they see at night. Constant connectivity offers convenience, information and social contact, but it has also prompted a growing interest in "digital detox", deliberately reducing or temporarily stopping the use of digital devices.

Advocates argue that time away from screens can improve sleep, concentration and relationships. Some people report feeling calmer and more present after spending a weekend without notifications. Retreats, holidays and apps that block distracting websites have emerged to meet demand.

Research on the effects of digital detox is mixed. Some studies have found improvements in wellbeing when participants reduced social media use, particularly when they had previously used it heavily. Others have found little lasting effect, or that abrupt abstinence led to anxiety about missing important information. The benefits seem to depend on how people use technology and why they want to reduce it.

Critics of the detox concept argue that framing technology as a toxin to be periodically removed is unhelpful. Digital tools are deeply integrated into work, education and social life, and complete withdrawal is unrealistic for most people. Short breaks may simply be followed by a return to the same habits.

Many experts therefore favour a more sustainable approach sometimes called digital wellbeing. This involves examining which uses of technology add value and which cause stress, and making ongoing changes: turning off non-essential notifications, keeping phones out of bedrooms, scheduling time for focused work and prioritising face-to-face interaction.

The aim is not to reject technology but to use it intentionally, so that it serves people's goals rather than controlling their attention.
? c | What is a digital detox? | *Deliberately reducing or stopping the use of digital devices | Cleaning a phone | Buying a new device | Checking notifications more frequently | The first paragraph explains. | deliberately reducing or temporarily stopping the use of digital devices.
? c | What did some studies find about abrupt abstinence? | *It led to anxiety about missing information | It always improved wellbeing | It had no effect on anyone | It created lasting habit changes | The third paragraph explains. | abrupt abstinence led to anxiety about missing important information.
? c | What do critics argue about completely withdrawing from digital tools? | *It is unrealistic for most people. | It is completely realistic for most people. | It permanently prevents returning to old habits. | It causes no disruption to work or education. | The fourth paragraph explains that critics view complete withdrawal as unrealistic because digital tools are deeply integrated into work, education and social life. | complete withdrawal is unrealistic for most people.
? c | What is the more sustainable approach called? | *digital wellbeing | digital detox | abrupt abstinence | constant connectivity | The fifth paragraph states that many experts favour a more sustainable approach sometimes called digital wellbeing. | sometimes called digital wellbeing.
? c | What is the aim, according to the writer? | *To use technology intentionally | To reject technology | To use technology more | To abandon face-to-face contact | The last paragraph explains. | The aim is not to reject technology but to use it intentionally

## Creativity in later life | PF
Popular culture often associates creativity and innovation with youth. Stories of young entrepreneurs and prodigies dominate the media, and many people assume that creative abilities decline with age. Research, however, presents a more varied picture.

Studies of scientists, inventors and artists suggest that creativity can peak at very different ages depending on the type of work. Fields that reward bold conceptual leaps, such as theoretical mathematics, may favour younger people. By contrast, fields that depend on accumulated knowledge and experience, such as history, philosophy and many forms of writing, often see significant achievements later in life.

Some researchers distinguish between two types of creators. "Conceptual" innovators make sudden, radical breakthroughs, often early in their careers. "Experimental" innovators work through gradual trial and error, refining their ideas over many years, and their most important work frequently comes later.

Ageing also brings cognitive changes. While processing speed and some aspects of memory may decline, knowledge, vocabulary and the ability to see connections between different areas often continue to develop. Older adults may also be less concerned with others' opinions, allowing them to take creative risks.

Engaging in creative activities appears to benefit older people themselves. Programmes involving music, painting, writing or dance have been associated with improved mood, social connection and cognitive health.

Societies are ageing rapidly, and these findings challenge assumptions that older people are primarily recipients of care. Many continue to contribute ideas, art and innovation well into their seventies and beyond, provided they have opportunities and encouragement to do so.
? c | What does popular culture often associate with creativity? | *Youth | Old age | Wealth | Routine | The first paragraph explains. | Popular culture often associates creativity and innovation with youth.
? c | In which fields are significant achievements often later in life? | *Fields depending on accumulated knowledge, like history | Theoretical mathematics | Sports | Fields requiring bold conceptual leaps | The second paragraph explains. | fields that depend on accumulated knowledge and experience, such as history, philosophy and many forms of writing
? c | What kind of innovators work through gradual trial and error? | *experimental innovators | conceptual innovators | young prodigies | theoretical mathematicians | The third paragraph contrasts "conceptual" innovators with "experimental" innovators, who refine their ideas through gradual trial and error. | "Experimental" innovators work through gradual trial and error
? c | How do knowledge and vocabulary often change as people age? | *They often continue to develop. | They usually decline quickly with age. | They disappear once processing speed slows. | They peak in youth and never grow later. | The fourth paragraph explains that even though processing speed may decline, knowledge, vocabulary and the ability to connect ideas often continue to develop with age. | knowledge, vocabulary and the ability to see connections between different areas often continue to develop.
? c | What have creative programmes for older people been associated with? | *Improved mood, social connection and cognitive health | Higher stress | Lower social contact | Faster cognitive decline | The fifth paragraph explains. | have been associated with improved mood, social connection and cognitive health.

## Science needs failure | ED
Scientific progress is often presented as a series of brilliant discoveries. Textbooks and news reports highlight breakthroughs, while the many experiments that failed are rarely mentioned. Yet failure is not an unfortunate side effect of science; it is central to how science works.

The scientific method depends on testing ideas that may turn out to be wrong. A hypothesis is valuable precisely because it can be disproved. When an experiment fails to produce the expected result, it can reveal flaws in theories, prompt new questions and lead researchers in unexpected directions. Several important discoveries, including some medicines, emerged from experiments designed for entirely different purposes.

However, the culture of research does not always value failure. Academic careers often depend on publishing in prestigious journals, which have traditionally favoured positive and surprising results. Studies that find no effect are less likely to be published, a problem known as publication bias. As a result, the scientific record may overstate the evidence for certain findings, and other researchers may waste time repeating experiments that have already failed.

Pressure to produce positive results can also encourage questionable practices, such as selectively reporting data or analysing results in multiple ways until something appears significant.

In response, reforms are spreading. Some journals now accept studies based on their methods before results are known, guaranteeing publication regardless of outcome. Databases allow researchers to register studies in advance and report negative findings. Some funders actively support replication studies.

Recognising the value of failure, advocates argue, would make science more honest, efficient and ultimately more successful.
? c | Why is a hypothesis valuable, according to the text? | *It can be disproved | It is always correct | It is easy to publish | It avoids any need for testing | The second paragraph explains. | A hypothesis is valuable precisely because it can be disproved.
? c | What is the problem of studies with no effect being less likely to be published called? | *publication bias | replication research | hypothesis testing | advance registration | The third paragraph names publication bias as the problem that studies finding no effect are less likely to be published. | a problem known as publication bias.
? c | What can pressure to produce positive results encourage? | *Questionable practices like selective reporting | More honest research | Fewer publications | Routine publishing of negative findings | The fourth paragraph explains. | can also encourage questionable practices, such as selectively reporting data
? c | What reform have some scientific journals introduced to address publication bias? | *They accept studies based on their methods before results are known. | They reject any study that reports negative or null findings. | They forbid researchers from registering study plans in advance. | They publish articles only when results look statistically positive. | The fifth paragraph notes that some journals accept studies based on their methods before results are known, guaranteeing publication regardless of outcome. | Some journals now accept studies based on their methods before results are known
? c | What do advocates argue recognising failure would do? | *Make science more honest, efficient and successful | Slow science down | Reduce funding | Increase selective data reporting | The last paragraph explains. | would make science more honest, efficient and ultimately more successful.

## The right to repair | SH
When a smartphone screen cracks or a washing machine stops working, many consumers face a frustrating choice: pay a high price for official repairs or replace the product entirely. Increasingly, people are demanding a "right to repair", the ability to fix the products they own or have them fixed by independent repairers at reasonable cost.

Advocates argue that many modern products are deliberately difficult to repair. Components may be glued rather than screwed together, special tools may be required, and manufacturers may restrict access to spare parts, manuals and diagnostic software. Some products contain software that prevents unofficial replacement parts from working.

These practices have environmental consequences. Electronic waste is one of the fastest-growing waste streams in the world, and much of it is not properly recycled. Extending the life of products through repair reduces the need for new manufacturing, which consumes energy and raw materials.

Manufacturers have raised several objections. They argue that unauthorised repairs could compromise safety, for example with batteries, and that sharing technical information could expose intellectual property or create security risks. They also note that official repair networks guarantee quality.

Nevertheless, the right-to-repair movement has achieved significant progress. Several jurisdictions have passed laws requiring manufacturers to make spare parts and repair information available for a certain number of years. Some companies now sell repair kits directly to consumers, and repair scores rating how easily products can be fixed have been introduced in some markets.

The movement reflects a broader shift in attitudes towards consumption, away from disposability and towards products designed to last.
? c | What does the right to repair mean? | *Being able to fix your products or use independent repairers at reasonable cost | Free products | Returning products for any reason | Banning official repair services | The first paragraph explains. | the ability to fix the products they own or have them fixed by independent repairers at reasonable cost.
? c | How may products be made difficult to repair? | *Components glued and access to parts restricted | Using bright colours | Selling them cheaply | Publishing free repair manuals | The second paragraph explains. | Components may be glued rather than screwed together
? c | What does the text state about electronic waste worldwide? | *It is one of the fastest-growing waste streams in the world. | It is shrinking steadily thanks to official repair networks. | It is almost completely recycled across every major market. | It can only be reduced by replacing devices more frequently. | The third paragraph states that electronic waste is one of the fastest-growing waste streams globally and that much of it is not properly recycled. | Electronic waste is one of the fastest-growing waste streams in the world
? c | What safety concern do manufacturers raise about unauthorised repairs? | *safety with batteries | delays with spare parts | costs of official repairs | scores for repairability | The fourth paragraph mentions that manufacturers worry unauthorised repairs could compromise safety, giving batteries as an example. | for example with batteries
? c | What does the movement reflect? | *A shift away from disposability towards durable products | More consumption | Less interest in technology | Support for shorter product lifespans | The last paragraph explains. | away from disposability and towards products designed to last.

## Travelling alone | TR
Solo travel, once considered unusual, has become increasingly popular. Travel companies report growing numbers of people booking trips alone, from students taking gap years to retirees exploring new countries. Women make up a significant share of solo travellers.

People travel alone for many reasons. Some simply cannot find companions whose schedules, budgets or interests match their own. Others actively choose independence, valuing the freedom to set their own pace, change plans spontaneously and pursue their own interests without compromise.

Many solo travellers describe the experience as transformative. Without a companion to rely on, they must navigate unfamiliar places, solve problems and make decisions independently, which can build confidence and resilience. Travelling alone also often makes people more open to meeting others, whether fellow travellers or local residents.

There are, however, challenges. Loneliness can be a problem, particularly during long trips or at mealtimes. Solo travellers often pay more, since accommodation is frequently priced per room rather than per person. Safety is a significant concern, especially for women travelling in some destinations, and solo travellers lack someone to help in emergencies.

The industry has responded with services designed for solo travellers, including group tours for people travelling alone, accommodation without supplements for single occupancy and social events in hostels. Online communities allow travellers to share advice and arrange to meet.

Experienced solo travellers recommend careful preparation: researching destinations, sharing itineraries with family or friends, keeping digital copies of important documents and trusting instincts in unfamiliar situations. Many argue that, with sensible precautions, the rewards of travelling alone far outweigh the risks.
? c | Why do some people travel alone? | *They cannot find companions with matching schedules or interests | They are not allowed to travel with others | It is always cheaper | They prefer rigid group schedules | The second paragraph explains. | Some simply cannot find companions whose schedules, budgets or interests match their own.
? c | How can solo travel build confidence? | *Travellers must solve problems and make decisions independently | Travellers follow a guide all the time | Travellers stay at home | Travellers avoid unfamiliar places | The third paragraph explains. | they must navigate unfamiliar places, solve problems and make decisions independently
? c | What does the text say about how much solo travellers often pay for accommodation? | *They often pay more, as rooms are frequently priced per room. | They often pay less than people sharing a room together. | They always receive free single-occupancy discounts everywhere. | They are charged strictly per person in every accommodation. | The fourth paragraph notes that solo travellers often pay more because accommodation is frequently priced per room rather than per person. | Solo travellers often pay more
? c | What do experienced solo travellers recommend sharing with family or friends? | *their itineraries | their travel budgets | their room charges | their bank details | The final paragraph advises careful preparation, including sharing itineraries with family or friends. | sharing itineraries with family or friends
? c | What do many solo travellers argue? | *The rewards outweigh the risks with sensible precautions | Solo travel is too dangerous | Solo travel is boring | Careful preparation is unnecessary | The last paragraph explains. | the rewards of travelling alone far outweigh the risks.

## Doing well by doing good? | WK
In the past, many people believed that the sole responsibility of a business was to make profits for its shareholders while obeying the law. Today, companies are increasingly expected to consider their impact on employees, communities and the environment. This expectation is often described as corporate social responsibility.

Companies engage in social responsibility in many ways: reducing carbon emissions, ensuring fair working conditions in supply chains, supporting local charities or encouraging employees to volunteer. Many publish annual reports describing their environmental and social performance.

Supporters argue that responsible behaviour benefits companies themselves. Consumers, particularly younger ones, increasingly prefer brands that share their values. Employees may be more motivated and loyal when they believe their employer contributes positively to society. Investors are paying growing attention to environmental and social risks, which can affect long-term profitability.

Critics, however, question how much of this activity reflects genuine commitment. Some companies are accused of "greenwashing", promoting minor environmental initiatives while continuing harmful practices elsewhere. Social responsibility reports are often voluntary and difficult to verify, and companies may highlight positive stories while omitting negative ones.

Others argue that relying on voluntary corporate action is insufficient. They contend that serious problems, such as climate change and labour exploitation, require binding regulations rather than goodwill.

In response, some governments are introducing mandatory reporting requirements and due diligence laws, obliging companies to identify and address human rights and environmental risks in their supply chains. The debate increasingly centres not on whether companies have social responsibilities, but on how they can be held accountable for meeting them.
? c | What was the traditional view of business responsibility? | *To make profits for shareholders while obeying the law | To support charities | To protect the environment | To publish annual social reports | The first paragraph explains. | the sole responsibility of a business was to make profits for its shareholders while obeying the law.
? c | Why might responsible behaviour benefit companies? | *Consumers and employees prefer companies that share their values | It reduces taxes | It is required everywhere | It lowers employee loyalty | The third paragraph explains. | Consumers, particularly younger ones, increasingly prefer brands that share their values.
? c | What is promoting minor environmental initiatives while continuing harmful practices called? | *greenwashing | due diligence | employee volunteering | social responsibility | The fourth paragraph explains that companies accused of promoting minor environmental initiatives while continuing harmful practices are engaging in "greenwashing". | Some companies are accused of "greenwashing"
? c | What do critics note about corporate social responsibility reports? | *They are often voluntary and difficult to verify. | They are always independently verified by external auditors. | They force companies to publish every negative story openly. | They are already governed by uniform binding global laws. | The fourth paragraph points out that corporate social responsibility reports are often voluntary and difficult to verify. | Social responsibility reports are often voluntary and difficult to verify
? c | What does the debate increasingly centre on? | *How companies can be held accountable | Whether companies have social responsibilities | Whether profits matter | Whether companies must obey laws | The last paragraph explains. | how they can be held accountable for meeting them.

## When species invade | AN
When a plant, animal or microorganism is introduced to an area outside its natural range, it usually fails to establish itself. Occasionally, however, a newcomer thrives, spreading rapidly and causing significant ecological and economic harm. Such organisms are known as invasive species.

Invasive species are often introduced by human activity, sometimes deliberately and sometimes by accident. Plants have been imported for gardens, animals released as pets or for hunting, and countless organisms carried unintentionally in the ballast water of ships, in shipments of timber or on travellers' clothing. Global trade and travel have greatly increased the frequency of such introductions.

Once established, invasive species can outcompete native species for food and space, prey on animals that have no evolved defences or introduce diseases. On islands, where wildlife has often evolved in isolation, the effects can be particularly severe; introduced predators such as rats and cats have contributed to the extinction of numerous bird species.

The economic costs are also substantial. Invasive insects can devastate crops and forests, aquatic plants can block waterways and certain species damage infrastructure. Estimates suggest the global costs run into many billions of dollars each year.

Preventing introductions is generally far cheaper than controlling established populations. Many countries inspect imported goods, regulate the trade in plants and animals and require ships to treat ballast water. Early detection programmes, often involving members of the public, can identify new invasions before they spread.

Once a species is widespread, eradication is often impossible, and management focuses on limiting its impact. Some successful eradications, particularly of rats on islands, have allowed native wildlife to recover dramatically.
? c | What happens to most introduced species? | *They usually fail to establish themselves | They always spread rapidly | They become native | They always boost local biodiversity | The first paragraph explains. | it usually fails to establish itself.
? c | How have many organisms been introduced unintentionally? | *In ships' ballast water and timber shipments | Through radio signals | Through rain | Through lightning strikes | The second paragraph explains. | carried unintentionally in the ballast water of ships, in shipments of timber
? c | How have introduced predators such as rats and cats affected island wildlife? | *They have contributed to the extinction of numerous bird species. | They have helped native birds evolve stronger natural defences. | They have failed to survive in isolated island environments. | They have protected native wildlife from invasive aquatic plants. | The third paragraph states that on islands, introduced predators such as rats and cats have contributed to the extinction of numerous bird species. | have contributed to the extinction of numerous bird species.
? c | What is generally far cheaper than controlling established populations? | *preventing introductions | attempting total eradication | clearing blocked waterways | replanting devastated forests | The fifth paragraph states that preventing introductions through inspections and regulations is generally far cheaper than controlling established populations. | Preventing introductions is generally far cheaper than controlling established populations.
? c | What has happened after some eradications of rats on islands? | *Native wildlife has recovered dramatically | New invasions followed | Nothing changed | Native wildlife declined further | The last paragraph explains. | have allowed native wildlife to recover dramatically.

## The limits of human performance | HS
World records in athletics continue to fall, though more slowly than in the past. Sports scientists have long debated whether there are ultimate limits to human physical performance and how close athletes are to reaching them.

Over the twentieth century, performance improved dramatically. Part of this progress reflected better nutrition, training methods and medical care, as well as the professionalisation of sport, which allowed athletes to train full-time. Increased participation also mattered: as more people around the world took up sport, the chances of discovering exceptionally talented individuals grew.

Technology has played an important role too. Improvements in tracks, shoes, swimsuits and equipment have enhanced performance, sometimes controversially. In several sports, governing bodies have banned or restricted equipment considered to offer an unfair advantage, raising questions about where the boundary lies between human achievement and technological assistance.

Some researchers have analysed historical data and suggested that improvements in many events are levelling off, indicating that athletes may be approaching biological limits. Human physiology imposes constraints on factors such as the speed at which muscles contract and the body's capacity to deliver oxygen.

However, predictions about limits have often been proved wrong. Barriers once thought impossible to break, such as running a mile in under four minutes, have been surpassed. Advances in understanding genetics, recovery and psychology may unlock further improvements.

The question also raises ethical concerns. As margins of victory narrow, the temptation to use prohibited substances may grow. Ensuring fair competition while recognising the role of science and technology remains one of the central challenges facing modern sport.
? c | What contributed to performance improvements in the twentieth century? | *Better nutrition, training methods and medical care | Fewer competitions | Smaller stadiums | Declining athlete participation | The second paragraph explains. | Part of this progress reflected better nutrition, training methods and medical care
? c | Why did increased participation matter? | *More chances of discovering exceptional talent | Fewer injuries | Cheaper tickets | Smaller global audiences | The second paragraph explains. | the chances of discovering exceptionally talented individuals grew.
? c | How have governing bodies responded to equipment considered to give athletes an unfair advantage? | *They have banned or restricted such equipment. | They have approved all new equipment without limits. | They have stopped recognising world records in athletics. | They have banned athletes from training full-time. | The third paragraph notes that in several sports, governing bodies have banned or restricted equipment deemed to offer an unfair advantage. | governing bodies have banned or restricted equipment considered to offer an unfair advantage
? c | Which barrier, once thought impossible, has been surpassed? | *running a mile in under four minutes | running a marathon in under one hour | completing a race without using any oxygen | breaking world records without any training | The fifth paragraph cites running a mile in under four minutes as a barrier once thought impossible that athletes have surpassed. | such as running a mile in under four minutes
? c | What ethical concern does the question raise? | *Narrow margins may increase the temptation to use prohibited substances | Records are too easy | Athletes train too little | Governing bodies allow unfair gear | The last paragraph explains. | the temptation to use prohibited substances may grow.

## Alone in a connected world | PF
In an era of instant communication and social media, it might seem paradoxical that loneliness is described by some health experts as a growing public health concern. Yet surveys in many countries suggest that substantial numbers of people report feeling lonely often or always.

Loneliness is not the same as being alone. It refers to the painful feeling that one's social relationships are insufficient in number or quality. People can feel lonely in a crowd or within a marriage, while others live alone contentedly.

Research has linked chronic loneliness to a range of health problems, including depression, cardiovascular disease, weakened immunity and cognitive decline. Some studies suggest that its effects on mortality may be comparable to those of other well-known risk factors.

Loneliness affects all age groups. Older adults may experience it after retirement, bereavement or reduced mobility. Surprisingly, several surveys have found high levels of loneliness among young adults, who may face transitions such as moving away for study or work, and who sometimes compare their social lives unfavourably with others online.

Several social changes may contribute, including smaller households, greater geographic mobility and longer working hours that reduce time for relationships and community activities.

Responses have emerged at many levels. Some governments have appointed officials responsible for addressing loneliness. Doctors in some countries can refer patients to community activities, such as walking groups, art classes or volunteering, an approach known as social prescribing. Neighbourhood initiatives, intergenerational programmes and well-designed public spaces can also encourage connection.

Ultimately, addressing loneliness may require recognising social connection not as a private matter, but as an essential component of health and wellbeing.
? c | What does loneliness refer to? | *The feeling that one's relationships are insufficient | Living alone | Having no phone | Avoiding all social media | The second paragraph explains. | the painful feeling that one's social relationships are insufficient in number or quality.
? c | What does the text point out about people who live alone? | *Some live alone contentedly without feeling lonely. | Everyone who lives alone always feels lonely. | People cannot feel lonely within a marriage or crowd. | Loneliness affects only older adults living alone. | The second paragraph distinguishes loneliness from being alone, noting that some people live alone contentedly while others feel lonely in a crowd or marriage. | while others live alone contentedly.
? c | What have several surveys found surprisingly? | *High levels of loneliness among young adults | No loneliness among older people | That loneliness is rare | That married people never feel lonely | The fourth paragraph explains. | several surveys have found high levels of loneliness among young adults
? c | What is referring patients to community activities called? | *social prescribing | instant communication | geographic mobility | cognitive decline | The sixth paragraph explains that doctors referring patients to community activities such as walking groups or volunteering is known as social prescribing. | an approach known as social prescribing.
? c | What may addressing loneliness ultimately require? | *Recognising social connection as essential to health | Banning social media | Larger houses | Treating loneliness as strictly private | The last paragraph explains. | recognising social connection not as a private matter, but as an essential component of health and wellbeing.

## Buildings that bend | HF
Earthquakes themselves rarely kill people directly. Most deaths and injuries occur when buildings collapse. As a result, the design of earthquake-resistant structures is one of the most important tools for reducing the toll of seismic disasters.

Engineers have developed a range of strategies. Modern building codes in earthquake-prone regions typically require structures to be flexible enough to absorb and dissipate seismic energy, rather than rigid. Reinforced concrete and steel frames allow buildings to bend without breaking, giving occupants time to escape.

More advanced techniques isolate buildings from ground movement. Base isolation systems place flexible bearings, often made of layers of rubber and steel, between a building and its foundations. When the ground shakes, the bearings absorb much of the movement, so the building above moves far less. Some tall buildings contain large dampers, heavy weights or fluid-filled devices that counteract swaying.

Traditional architecture also offers lessons. In several earthquake-prone regions, historic wooden temples and houses have survived centuries of seismic activity thanks to flexible joints and lightweight construction.

The greatest challenge is often not technology but implementation. Many deaths occur in older buildings constructed before modern codes, or in rapidly growing cities where regulations are poorly enforced. Retrofitting existing buildings can be expensive, and in poorer regions resources are limited.

Simple, low-cost solutions can help. Engineers have developed techniques for strengthening masonry homes with affordable materials, and training local builders in safer methods can significantly reduce vulnerability. Experts emphasise that investing in safer construction before disasters is far more effective, and ultimately less costly, than responding afterwards.
? c | What causes most earthquake deaths and injuries? | *Building collapses | The ground opening | Fires only | Loud underground noise | The first paragraph explains. | Most deaths and injuries occur when buildings collapse.
? c | Why do building codes favour flexibility? | *Flexible buildings absorb and dissipate seismic energy | Flexible buildings are cheaper | Rigid buildings are illegal | Flexible frames eliminate steel use | The second paragraph explains. | to be flexible enough to absorb and dissipate seismic energy, rather than rigid.
? c | What are base isolation bearings often made of? | *layers of rubber and steel | blocks of rigid stone | sheets of fragile glass | bricks of dry clay | The third paragraph states that base isolation systems place flexible bearings, often made of layers of rubber and steel, between a building and its foundations. | often made of layers of rubber and steel
? c | In what kinds of buildings do many earthquake deaths occur? | *Older buildings built before modern codes, or where rules are poorly enforced. | Newer buildings constructed strictly after modern seismic codes. | Historic wooden temples built with flexible joints and light frames. | Tall structures equipped with base isolation bearings and dampers. | The fifth paragraph explains that many deaths happen in older buildings constructed before modern codes or in rapidly growing cities where regulations are poorly enforced. | Many deaths occur in older buildings constructed before modern codes
? c | What do experts emphasise? | *Investing in safer construction before disasters is more effective | Responding after disasters is cheaper | Technology alone solves the problem | Masonry homes cannot be reinforced | The last paragraph explains. | investing in safer construction before disasters is far more effective

## Laws against waste | FD
Roughly a third of the food produced in the world is lost or wasted, according to widely cited estimates. In wealthier countries, a significant share of this waste occurs in shops and homes, while in poorer countries more food is lost during harvesting, storage and transport.

Some governments have turned to legislation. Certain countries now prohibit large supermarkets from destroying unsold food that is still safe to eat, requiring them instead to donate it to charities or use it for animal feed or compost. Supporters argue that such laws have significantly increased food donations and raised public awareness.

Other measures target date labels. Many consumers discard food when it passes a "best before" date, although this label indicates quality rather than safety. Some retailers have removed such labels from fresh produce, and campaigns encourage people to use their senses to judge whether food is still good.

Businesses are also innovating. Apps connect restaurants and shops with customers who can buy surplus food at reduced prices. Some supermarkets sell "imperfect" fruit and vegetables that would previously have been rejected for cosmetic reasons.

Critics caution that donation laws can shift responsibility to charities, which may lack the capacity to store and distribute large quantities of perishable food. Others argue that reducing overproduction, rather than redistributing surplus, should be the priority.

Nevertheless, food waste has become a recognised policy issue. Reducing it is seen as a way to save money, conserve resources and lower greenhouse gas emissions, since food decomposing in landfill produces methane, a powerful greenhouse gas.
? c | Where does much food waste occur in wealthier countries? | *In shops and homes | During harvesting | During transport | During storage | The first paragraph explains. | In wealthier countries, a significant share of this waste occurs in shops and homes
? c | What do some countries require large supermarkets to do? | *Donate unsold safe food instead of destroying it | Lower all prices | Close at night | Ban imperfect fruit and vegetables | The second paragraph explains. | requiring them instead to donate it to charities
? c | What does a "best before" date actually indicate according to the text? | *It indicates food quality rather than safety. | It proves that food becomes unsafe after that date. | It requires shops to destroy unsold food immediately. | It warns consumers not to trust their own senses. | The third paragraph clarifies that a "best before" label indicates quality rather than safety, even though many consumers discard food once it passes. | this label indicates quality rather than safety.
? c | What do critics say charities may lack? | *the capacity to store and distribute food | the legal right to accept donations | the supply of perishable food items | the support of laws encouraging donations | The fifth paragraph explains that critics worry donation laws shift responsibility onto charities, which may lack the capacity to store and distribute large amounts of perishable food. | which may lack the capacity to store and distribute large quantities of perishable food.
? c | Why is reducing food waste linked to lower emissions? | *Food in landfill produces methane | Food waste stops rain | Food waste uses electricity | Decomposing food produces oxygen | The last paragraph explains. | food decomposing in landfill produces methane

## Predicting the weather | NW
Weather forecasts are so familiar that it is easy to forget how remarkable they are. Using observations from satellites, weather balloons, ships and thousands of ground stations, meteorologists can predict conditions days in advance with considerable accuracy. A five-day forecast today is roughly as reliable as a one-day forecast was several decades ago.

Modern forecasting relies on numerical weather prediction. The atmosphere is divided into a three-dimensional grid, and powerful supercomputers use the laws of physics to calculate how temperature, pressure, humidity and wind will change at each point over time.

Despite these advances, forecasts can never be perfect. The atmosphere is a chaotic system, meaning that tiny differences in initial conditions can grow into large differences over time. Because observations can never capture every detail of the atmosphere, small errors inevitably exist, and their effects grow, limiting how far ahead weather can be predicted precisely.

To address this uncertainty, forecasters use ensemble forecasting. Instead of running a single simulation, they run many slightly different versions. If most produce similar results, forecasters can be confident; if they diverge widely, the forecast is less certain. This approach allows forecasts to be expressed as probabilities, such as a seventy percent chance of rain.

Communicating uncertainty remains a challenge. Many people misunderstand probability forecasts, and forecasters must balance the risk of false alarms against the danger of failing to warn about severe weather.

Accurate forecasts have enormous value. They save lives by warning of storms and floods, help farmers plan planting and harvesting, and support industries from aviation to energy.
? c | How does a five-day forecast today compare with the past? | *It is roughly as reliable as a one-day forecast decades ago | It is less reliable | It is perfect | It shows no real improvement | The first paragraph explains. | A five-day forecast today is roughly as reliable as a one-day forecast was several decades ago.
? c | What is modern forecasting based on? | *numerical weather prediction | two-dimensional ground charts | purely historical averages | informal seasonal guesswork | The second paragraph states that modern forecasting relies on numerical weather prediction, using supercomputers and the laws of physics. | Modern forecasting relies on numerical weather prediction.
? c | Why can forecasts never be perfect? | *The atmosphere is chaotic and small errors grow | Computers are too slow | Satellites are unreliable | Observations capture every tiny detail | The third paragraph explains. | The atmosphere is a chaotic system
? c | How does ensemble forecasting handle uncertainty in initial atmospheric observations? | *Forecasters run many slightly different versions of a simulation. | Forecasters rely on only a single simulation for each forecast. | Forecasters discard all observations from satellites and balloons. | Forecasters eliminate all initial observation errors completely. | The fourth paragraph explains that instead of running a single simulation, ensemble forecasting runs many slightly different versions to assess certainty. | Instead of running a single simulation, they run many slightly different versions.
? c | What balance must forecasters strike? | *Between false alarms and failing to warn of severe weather | Between cost and speed | Between satellites and balloons | Between public opinion and government rules | The fifth paragraph explains. | balance the risk of false alarms against the danger of failing to warn about severe weather.

## The library reinvented | ED
With so much information available online, some predicted that public libraries would become obsolete. Instead, many libraries have reinvented themselves, and in some communities they are busier than ever.

Libraries still lend books, but their role has expanded considerably. Many provide free internet access and computers, which remain essential for people who cannot afford devices or connections at home. Librarians help users apply for jobs, access government services and develop digital skills.

Libraries have also become community spaces. They host language classes, homework clubs, reading groups for children and talks by local experts. Some offer "makerspaces" with 3D printers and tools, while others lend unusual items such as musical instruments or gardening equipment. For many people, particularly older residents and young families, libraries are one of the few public places where they can spend time without being expected to buy anything.

Their role in combating misinformation has also grown. Librarians are trained to evaluate sources and can help users distinguish reliable information from misleading content.

Nevertheless, libraries face serious challenges. In many places, budgets have been cut, leading to reduced opening hours, fewer staff and closures. Some libraries rely increasingly on volunteers. Digital lending raises complex issues, as publishers often charge libraries higher prices for e-books than consumers pay.

Supporters argue that libraries represent a rare democratic institution, open to everyone regardless of income, age or background. As societies become more digital and, in some ways, more divided, they contend that libraries' importance is increasing rather than declining.
? c | What did some people predict about libraries? | *They would become obsolete | They would become more expensive | They would replace schools | They would only survive in large cities | The first paragraph explains. | some predicted that public libraries would become obsolete.
? c | Why is free internet access at libraries essential? | *Some people cannot afford devices or connections | It is faster than at home | It is required by law | Most people prefer to study away from home | The second paragraph explains. | which remain essential for people who cannot afford devices or connections at home.
? c | What spaces with 3D printers and tools do some libraries offer? | *makerspaces | bookshops | newsrooms | warehouses | The third paragraph states that some libraries offer "makerspaces" equipped with 3D printers and tools. | Some offer "makerspaces" with 3D printers and tools
? c | What issue do libraries face regarding the cost of e-books? | *Publishers often charge libraries higher prices than consumers pay. | Publishers often charge libraries lower prices than consumers pay. | Publishers provide all digital books to libraries completely free. | Publishers prohibit libraries from lending out printed books. | The fifth paragraph points out that digital lending poses challenges because publishers often charge libraries higher prices for e-books than individual consumers pay. | publishers often charge libraries higher prices for e-books than consumers pay.
? c | How do supporters describe libraries? | *A rare democratic institution open to everyone | An outdated service | A business | A place mainly for academic researchers | The last paragraph explains. | libraries represent a rare democratic institution

## Whose treasures? | ED
The world's great museums hold vast collections of objects from other cultures, many acquired during periods of colonial rule. In recent years, there have been growing demands for the return of cultural artefacts to the countries and communities from which they were taken.

Advocates of return, often called restitution, argue that many objects were acquired through conquest, theft or under conditions in which meaningful consent was impossible. For source communities, these artefacts may have profound religious, historical or cultural significance, and their absence represents a continuing loss. Returning them, supporters argue, is a matter of justice and an opportunity to acknowledge historical wrongs.

Museums have traditionally offered several counterarguments. Some have claimed that objects are safer in their care, with better conservation facilities and security. Others argue that "universal museums" allow millions of visitors to see artefacts from many cultures side by side, promoting understanding of shared human history. Legal restrictions in some countries also prevent national collections from being permanently transferred.

These arguments have been increasingly challenged. Many countries seeking returns have built modern museums capable of caring for artefacts, and critics note that the idea of universal access is undermined when people from source countries cannot easily obtain visas to visit the museums holding their heritage.

In recent years, several museums and governments have returned significant collections, and others have launched research into the origins of their holdings. Alternative arrangements, including long-term loans, joint exhibitions and digital sharing, have also been explored.

The debate raises fundamental questions about ownership, memory and the role of museums. Increasingly, the conversation is shifting from whether objects should be returned to how restitution can be carried out fairly and collaboratively.
? c | What is the return of cultural artefacts often called? | *restitution | conquest | colonisation | conservation | The second paragraph notes that the return of cultural artefacts to their source communities is often called restitution. | often called restitution
? c | Why do advocates argue for return? | *Many objects were taken through conquest or without real consent | Museums are too full | Objects are damaged | Visitors no longer want to see them | The second paragraph explains. | many objects were acquired through conquest, theft or under conditions in which meaningful consent was impossible.
? c | What do "universal museums" claim to offer? | *A chance to see artefacts from many cultures side by side | Free entry | Better weather | Ownership of every object they display | The third paragraph explains. | allow millions of visitors to see artefacts from many cultures side by side
? c | Why do critics argue the idea of "universal museums" is undermined? | *People from source countries cannot easily obtain visas to visit them. | People from source countries can easily obtain visas to visit them. | Source countries have no modern museums able to care for artefacts. | No museum or government has ever returned a single collection. | The fourth paragraph explains that critics see universal access as undermined when people from source countries cannot easily obtain visas to visit the museums holding their heritage. | when people from source countries cannot easily obtain visas
? c | How is the conversation shifting? | *From whether to return objects to how to do it fairly | From museums to schools | Away from the topic entirely | From returning objects to buying new ones | The last paragraph explains. | the conversation is shifting from whether objects should be returned to how restitution can be carried out fairly and collaboratively.
"""

PASSAGES["C2"] = """
## The tyranny of metrics | WK
There is a seductive logic to measurement. If we can quantify performance, the reasoning goes, we can reward success, identify failure and allocate resources rationally. Hospitals are ranked by waiting times, schools by examination results, researchers by citation counts and employees by an ever-growing array of key performance indicators. Few would argue that such information is useless. The difficulty lies in what happens when the number ceases to be a means of understanding and becomes the goal itself.

The economist Charles Goodhart gave his name to a principle that captures the problem: when a measure becomes a target, it ceases to be a good measure. Faced with targets, people adapt their behaviour not necessarily to improve the underlying reality but to improve the figure. Schools under pressure to raise pass rates may concentrate on pupils near the grade boundary while neglecting both the most and least able. Police forces judged on recorded crime may, consciously or otherwise, record less of it. Hospitals required to treat patients within a fixed time may reclassify waiting areas so that the clock stops sooner.

Such distortions are rarely the result of outright dishonesty. More often they arise from a gradual narrowing of attention, in which whatever is counted crowds out whatever is not. Qualities that resist quantification, such as judgement, trust, curiosity and care, become invisible and therefore expendable.

None of this amounts to an argument against measurement as such. Data can reveal patterns that intuition misses and hold institutions to account. The lesson, rather, is one of humility: metrics should inform judgement, not replace it. They work best when used diagnostically, by people who understand their limitations, and least well when tied mechanically to rewards and punishments. A number, after all, is a representation of something we value, and the danger lies in forgetting the distinction.
? c | According to Goodhart's principle, what happens when a measure becomes a target? | *It ceases to be a good measure | It becomes more accurate | It is abandoned | It becomes harder to manipulate | The second paragraph states the principle. | when a measure becomes a target, it ceases to be a good measure.
? c | How might schools respond to pressure on pass rates? | *By concentrating on pupils near the grade boundary | By helping all pupils equally | By abolishing exams | By prioritising the least able pupils | The second paragraph gives the example. | may concentrate on pupils near the grade boundary
? c | What does the writer state about outright dishonesty as a cause of metric-driven distortions? | *It is rarely the cause of such distortions. | It is usually the primary cause of them. | It explains nearly every institutional failure. | It is far more common than a narrowing of attention. | The third paragraph explicitly states that such distortions are rarely the result of outright dishonesty. | Such distortions are rarely the result of outright dishonesty.
? c | Name one quality that the writer says resists quantification. | *Curiosity | Waiting times | Citation counts | Examination results | The third paragraph lists curiosity alongside judgement, trust and care as qualities that resist quantification. | such as judgement, trust, curiosity and care
? c | What is the writer's overall position? | *Metrics should inform judgement rather than replace it | Measurement should be abandoned | Numbers are always reliable | Targets should override human judgement | The last paragraph concludes. | metrics should inform judgement, not replace it.

## The uses of nostalgia | DL
For much of its history, nostalgia was regarded as an affliction. The term was coined in the seventeenth century by a Swiss physician to describe the acute homesickness suffered by soldiers far from home, a condition thought capable of causing fever and even death. By the twentieth century it had shed its medical associations, but it retained a faintly pejorative air, implying sentimentality and a refusal to engage with the present.

Recent psychological research has complicated this picture considerably. Studies suggest that nostalgic reflection, far from being merely escapist, can serve important functions. Recalling meaningful past experiences appears to strengthen a sense of social connectedness, bolster self-esteem and provide a feeling of continuity between who we were and who we are. People who are lonely or anxious often turn to nostalgic memories, and in doing so may find a measure of comfort and even renewed motivation.

Yet nostalgia is selective by nature. Memory tends to soften past hardships and amplify past pleasures, a phenomenon sometimes described as rosy retrospection. The "good old days" are frequently good largely in retrospect. When this selectivity operates at a collective level, it can acquire considerable cultural and political force. Appeals to a lost golden age, whether in advertising or public life, draw their power precisely from their vagueness, since an idealised past cannot easily be contradicted.

The question, then, is not whether nostalgia is good or bad, but how it is used. As a private resource for meaning and resilience, it may be valuable. As a basis for collective decision-making, it warrants scepticism, particularly when it obscures the inequalities and hardships that the past contained. A mature relationship with the past, one might argue, involves both affection and clear-sightedness: cherishing what was valuable without pretending that nothing has improved.
? c | How was nostalgia originally regarded? | *As a medical condition | As a virtue | As a political movement | As a sign of resilience | The first paragraph explains. | was regarded as an affliction.
? c | What functions can nostalgic reflection serve, according to research? | *Strengthening social connectedness and self-esteem | Causing fever | Improving memory accuracy | Promoting social withdrawal | The second paragraph explains. | can serve important functions.
? c | What is the tendency to soften past hardships sometimes called? | *Rosy retrospection | Acute homesickness | Social connectedness | Selective escapism | The third paragraph identifies the tendency of memory to soften past hardships and amplify pleasures as rosy retrospection. | a phenomenon sometimes described as rosy retrospection.
? c | According to the writer, what gives appeals to a lost golden age their power? | *Their vagueness | Their factual precision | Their historical detail | Their clinical accuracy | The third paragraph explains that appeals to an idealised past draw their power precisely from their vagueness, which resists contradiction. | draw their power precisely from their vagueness
? c | What does the writer recommend? | *Combining affection for the past with clear-sightedness | Rejecting the past entirely | Basing policy on nostalgia | Accepting idealised memories uncritically | The last paragraph concludes. | involves both affection and clear-sightedness

## Can a machine be creative? | TE
When an image generated by artificial intelligence wins an art competition, or a piece of music composed by an algorithm is mistaken for the work of a human, the reaction is often a mixture of fascination and unease. The unease stems partly from economic anxiety: illustrators, translators and musicians fear for their livelihoods. But it also reflects a deeper uncertainty about what creativity is and whether it can belong to a machine.

Sceptics argue that generative systems do not create in any meaningful sense. They identify statistical patterns in vast quantities of existing human work and produce outputs that recombine those patterns. Without intention, experience or understanding, the argument runs, they merely simulate creativity, much as a parrot simulates conversation.

Defenders counter that human creativity also involves recombination. Artists absorb influences, imitate predecessors and transform existing forms; few ideas emerge from nowhere. If novelty and value are the hallmarks of creativity, they suggest, it is unclear why the origin of a work should matter.

Perhaps the more productive question concerns not the machine but the human context. Much of what we value in art lies in its relationship to a life: the sense that a work expresses a particular perspective, struggle or vision. A novel about grief carries a different weight when we know it was written by someone who grieved. Machine-generated works, however technically accomplished, lack this biographical dimension, though they may still prove useful, decorative or even moving.

There are also pressing questions of fairness. Many systems have been trained on artists' work without their consent or compensation, raising issues that existing copyright law was not designed to address. Whatever one concludes about machine creativity in principle, these practical questions about credit, consent and livelihood demand answers.
? c | What does the unease about AI art partly stem from? | *Economic anxiety among creative workers | Lack of interest in art | The cost of computers | Poor technical quality in generated works | The first paragraph explains. | The unease stems partly from economic anxiety
? c | What do sceptics compare generative systems to? | *A parrot simulating conversation | A human artist | A camera | A printing press | The second paragraph makes the comparison. | much as a parrot simulates conversation.
? c | What do defenders argue regarding human creativity? | *That it also involves recombination | That it emerges entirely out of nowhere | That it never imitates earlier works | That it lacks both novelty and value | The third paragraph notes that defenders counter sceptics by arguing that human creativity likewise involves recombination. | Defenders counter that human creativity also involves recombination.
? c | What dimension does the writer say machine-generated works lack? | *The biographical dimension | The statistical dimension | The technical dimension | The decorative dimension | The fourth paragraph points out that, however technically accomplished, machine-generated works lack the biographical dimension connecting art to a human life. | lack this biographical dimension
? c | What practical issue does the final paragraph raise? | *Systems trained on artists' work without consent or compensation | Machines being too slow | Art becoming cheaper for everyone | Copyright laws overly restricting software developers | The last paragraph explains. | trained on artists' work without their consent or compensation

## Moderating the public square | CO
The early internet was celebrated as a space of unprecedented freedom, where anyone could publish anything and censorship would be technically impossible. Three decades later, the largest online platforms employ armies of moderators and sophisticated algorithms to decide what billions of people may say and see. How this power is exercised has become one of the defining questions of contemporary public life.

The case for moderation is straightforward. Unrestricted platforms can become vehicles for harassment, incitement to violence, fraud and the exploitation of children. Most people accept that some content should be removed, and platforms that fail to act face both public criticism and legal liability.

The difficulty lies at the margins. Distinguishing satire from hate speech, legitimate dissent from incitement, or contested scientific claims from dangerous misinformation requires contextual judgement that is difficult to apply consistently at scale. Automated systems struggle with irony and cultural nuance, while human moderators, often poorly paid and exposed to disturbing material, must make rapid decisions with limited information.

There is also the question of legitimacy. Decisions with profound consequences for public debate are frequently made by private companies according to rules they write themselves, enforce opaquely and may change at will. Critics on different sides accuse platforms of removing too much or too little, sometimes about the same content.

Proposed remedies vary. Some advocate greater transparency, including clear rules, explanations for removals and meaningful appeals. Others favour regulation that sets standards while preserving protections for lawful expression. A few argue for decentralised alternatives in which users have more control over what they see.

What seems clear is that the original vision of an unmoderated internet has proved untenable. The challenge now is to develop systems of governance that are effective, accountable and compatible with democratic values.
? c | How was the early internet celebrated? | *As a space of unprecedented freedom | As a tool for governments | As a commercial market | As a tightly regulated medium | The first paragraph explains. | was celebrated as a space of unprecedented freedom
? c | Why do automated moderation systems struggle? | *They have difficulty with irony and cultural nuance | They are too expensive | They work too slowly | They leave decisions entirely to users | The third paragraph explains. | Automated systems struggle with irony and cultural nuance
? c | How do critics view the amount of content that online platforms remove? | *They disagree, accusing platforms of removing either too much or too little. | They agree that platforms consistently remove far too much content. | They believe platforms remove only clearly unlawful material. | They think automated systems already strike an ideal balance. | The fourth paragraph observes that critics on different sides accuse platforms of removing either too much or too little, sometimes about the same content. | Critics on different sides accuse platforms of removing too much or too little
? c | Name one remedy that advocates of transparency propose. | *Meaningful appeals | Opaque private guidelines | Eliminating all moderation | Unexplained content removals | The fifth paragraph lists meaningful appeals alongside clear rules and explanations for removals as remedies proposed by transparency advocates. | including clear rules, explanations for removals and meaningful appeals.
? c | What does the writer conclude about the original vision? | *An unmoderated internet has proved untenable | It has been fully achieved | It should be restored | It can function safely without governance | The last paragraph concludes. | the original vision of an unmoderated internet has proved untenable.

## Lost in translation | CO
Every language contains words that seem to resist translation. Portuguese has saudade, a melancholic longing for something absent; Japanese has wabi-sabi, an aesthetic appreciation of imperfection and transience; German famously has Schadenfreude, pleasure taken in another's misfortune. Lists of such "untranslatable" words circulate widely, often accompanied by the implication that speakers of these languages experience emotions inaccessible to others.

Linguists tend to be more cautious. That a concept lacks a single equivalent word does not mean it cannot be expressed. English speakers are perfectly capable of feeling pleasure at a rival's misfortune; they simply need a phrase rather than a word to describe it. Indeed, the popularity of such lists in English demonstrates that the concepts are readily understood once explained.

Nevertheless, translation involves genuine losses. Words carry connotations, associations and rhythms that rarely survive intact. A term may be neutral in one language and charged in another; a pun or an echo of a famous text may have no counterpart. Literary translators speak of constant compromise, choosing between fidelity to meaning, to tone and to form, knowing that preserving one often sacrifices another.

There are also gains. A skilful translation can illuminate aspects of a text that readers of the original may overlook, and the encounter between languages can enrich both. Many writers have acknowledged that translation shaped their own style.

Perhaps the most valuable lesson of untranslatability is not that cultures are sealed off from one another, but that every language organises experience in particular ways. Encountering those differences, whether through learning languages or reading translations, can make us more aware of the assumptions embedded in our own words.
? c | What do lists of "untranslatable" words often imply? | *Speakers of those languages experience emotions inaccessible to others | All languages are identical | Translation is easy | Every culture shares the same emotional vocabulary | The first paragraph explains. | the implication that speakers of these languages experience emotions inaccessible to others.
? c | What do linguists argue? | *A concept without a single equivalent word can still be expressed | Some emotions cannot be felt in English | Translation is impossible | Phrases cannot express what single words convey | The second paragraph explains. | That a concept lacks a single equivalent word does not mean it cannot be expressed.
? c | How do literary translators characterise the nature of their work? | *As a process of constant compromise | As effortless substitution of single words | As preserving meaning, tone and form equally | As proof that cultures are sealed apart | The third paragraph notes that literary translators speak of constant compromise when choosing between meaning, tone and form. | Literary translators speak of constant compromise
? c | What can a skilful translation illuminate? | *Aspects of a text that readers of the original may overlook | Emotions wholly inaccessible to speakers of other languages | Secret meanings intentionally omitted by the original author | Grammatical errors hidden within the source language | The fourth paragraph highlights as a gain that a skilful translation can illuminate aspects of a text overlooked by readers of the original. | can illuminate aspects of a text that readers of the original may overlook
? c | What is the most valuable lesson of untranslatability, according to the writer? | *Every language organises experience in particular ways | Cultures are sealed off from one another | Translation should be avoided | Our own words contain no cultural assumptions | The last paragraph concludes. | every language organises experience in particular ways.

## Merit reconsidered | WK
Few principles command such broad assent as meritocracy, the idea that positions and rewards should be allocated according to talent and effort rather than birth or connections. Compared with aristocratic privilege or nepotism, it seems self-evidently fair. Yet in recent years a number of philosophers and social scientists have begun to question not only how meritocracy works in practice but whether its ideals are as benign as they appear.

The practical critique is familiar. Opportunities to develop talent are distributed unequally. Children from affluent families benefit from better schools, private tutoring, enriching activities and professional networks, so that apparent differences in merit often reflect differences in advantage. In this sense, meritocracy can launder inherited privilege, presenting outcomes shaped by circumstance as the deserved result of individual effort.

A more unsettling critique concerns the attitudes meritocracy fosters. If success is earned, those who succeed may come to believe they fully deserve their rewards, overlooking the role of luck in their talents, upbringing and timing. Conversely, those who fail may internalise their position as a judgement on their worth. Some scholars argue that this combination of pride at the top and humiliation at the bottom has contributed to resentment and social division.

Defenders respond that the remedy lies in making meritocracy more genuine, not in abandoning it. Equalising educational opportunity, they argue, would bring practice closer to principle. And few would wish to choose surgeons or pilots by lottery.

Critics do not necessarily disagree. Their point is rather that a society should not rely on merit alone as a measure of human worth, and that recognising the role of fortune might encourage greater humility among the successful and greater respect for forms of work that markets reward poorly.
? c | What is meritocracy? | *Allocating positions and rewards by talent and effort | Allocating positions by birth | Choosing leaders by lottery | Granting positions primarily through personal connections | The first paragraph defines it. | positions and rewards should be allocated according to talent and effort rather than birth or connections.
? c | According to the practical critique, what can meritocracy launder? | *Inherited privilege | Individual effort | Equal opportunity | Public humiliation | The second paragraph argues that meritocracy can launder inherited privilege by presenting outcomes shaped by advantage as earned merit. | meritocracy can launder inherited privilege
? c | What attitude might successful people develop? | *Believing they fully deserve their rewards | Feeling humiliated | Rejecting their success | Crediting luck for their success | The third paragraph explains. | those who succeed may come to believe they fully deserve their rewards
? c | What remedy do defenders of meritocracy propose for its flaws? | *Making meritocracy more genuine | Abandoning meritocratic ideals altogether | Selecting professionals by lottery | Returning to aristocratic privilege | The fourth paragraph states that defenders propose making meritocracy more genuine through equalising educational opportunity, rather than abandoning it. | the remedy lies in making meritocracy more genuine, not in abandoning it.
? c | What do critics ultimately argue? | *Merit should not be the only measure of human worth | Surgeons should be chosen by lottery | Talent does not exist | Selection based on talent should be abolished | The last paragraph explains. | a society should not rely on merit alone as a measure of human worth

## The idea of progress | ED
For much of the modern era, educated Westerners took for granted that history moved in a direction, and that the direction was upward. Advances in science, technology, medicine and political rights seemed to confirm a narrative of steady improvement. The twentieth century, with its world wars and genocides, shook this confidence profoundly, yet the idea of progress has proved remarkably resilient.

On many measurable dimensions, the optimists have a strong case. Global life expectancy has risen dramatically; extreme poverty has fallen; literacy has spread; infant mortality has declined. Those who lament the state of the world, they argue, often overlook the scale of these achievements, partly because news coverage focuses on sudden disasters rather than gradual improvements.

Sceptics do not deny these facts but question what they imply. Progress in one domain may coexist with deterioration in another. The same industrial development that lifted billions out of poverty has driven climate change and biodiversity loss whose costs will fall disproportionately on future generations. Material gains have not always translated into greater wellbeing, and advances can be reversed: hard-won rights have been eroded, and diseases once controlled have returned.

There is also a philosophical objection. To speak of progress is to assume a standard against which change can be measured, yet societies differ about what constitutes improvement. What one generation celebrates as liberation, another may regard as loss.

Perhaps the most defensible position lies between complacent optimism and despair. Progress is real but neither inevitable nor uniform; it is the product of human choices, institutions and effort, and it must be sustained deliberately. Recognising past achievements can provide grounds for hope, while recognising their fragility should guard against complacency.
? c | What shook confidence in progress? | *The world wars and genocides of the twentieth century | Scientific discoveries | Rising literacy | Expanding political rights | The first paragraph explains. | The twentieth century, with its world wars and genocides, shook this confidence profoundly
? c | Why do people often overlook achievements, according to optimists? | *News focuses on sudden disasters rather than gradual improvements | Achievements are secret | Statistics are unreliable | Disasters receive too little media attention | The second paragraph explains. | news coverage focuses on sudden disasters rather than gradual improvements.
? c | How do sceptics respond to measurable improvements such as rising global life expectancy? | *They accept these facts but question their broader implications. | They deny that life expectancy or literacy has actually risen. | They claim such gains are merely invented by optimistic media. | They argue that extreme poverty has increased alongside longer lives. | The third paragraph states that sceptics do not deny these measurable facts, questioning instead what they imply and what harms accompany them. | Sceptics do not deny these facts but question what they imply.
? c | What philosophical problem does speaking of progress involve? | *It assumes a standard against which change can be measured. | It denies that global life expectancy has genuinely increased. | It requires ignoring all historical wars and ecological losses. | It proves that every generation agrees on what improvement means. | The fourth paragraph explains that speaking of progress assumes a standard of measurement, even though societies disagree on what counts as improvement. | To speak of progress is to assume a standard against which change can be measured
? c | What position does the writer find most defensible? | *Between complacent optimism and despair | Complete optimism | Complete despair | Belief in automatic, inevitable progress | The last paragraph concludes. | Perhaps the most defensible position lies between complacent optimism and despair.

## When efficiency backfires | EN
In 1865, the English economist William Stanley Jevons observed something counterintuitive about coal. As steam engines became more efficient, using less coal to produce the same amount of power, total coal consumption did not fall. It rose. Cheaper effective power made engines profitable in new applications, and demand expanded accordingly. This phenomenon, now known as the Jevons paradox or the rebound effect, has significant implications for contemporary environmental policy.

Efficiency improvements are central to most strategies for reducing energy use and emissions. More efficient cars, appliances, buildings and lighting promise to deliver the same services with fewer resources. Yet when efficiency reduces costs, people may use more of the service. Drivers of fuel-efficient cars may travel further; cheaper lighting may encourage people to illuminate more spaces for longer. Money saved through efficiency may also be spent on other energy-intensive goods.

Economists debate the magnitude of these effects. In many cases, the rebound is partial: efficiency gains still produce net savings, though smaller than engineering calculations predict. In some circumstances, particularly where demand is highly responsive to price, the rebound may approach or even exceed the original savings.

The implication is not that efficiency is futile. It remains among the most cost-effective tools available. Rather, the paradox suggests that efficiency alone may be insufficient to achieve absolute reductions in resource use. Complementary policies, such as carbon pricing, regulations or caps on total consumption, may be needed to ensure that efficiency gains translate into genuine environmental benefits rather than simply enabling greater consumption.

The broader lesson concerns the limits of technological solutions to problems that are also social and economic. How societies choose to use the gains from innovation matters as much as the innovations themselves.
? c | What did Jevons observe about coal? | *Total consumption rose as engines became more efficient | Consumption fell sharply | Coal ran out | Total consumption remained completely unchanged | The first paragraph explains. | total coal consumption did not fall. It rose.
? c | What is the phenomenon now called? | *The Jevons paradox | The efficiency deficit | The carbon cap | The engineering calculation | The first paragraph explains that increased coal consumption following efficiency gains is now called the Jevons paradox or the rebound effect. | now known as the Jevons paradox or the rebound effect
? c | What might drivers of fuel-efficient cars do? | *Travel further | Drive less | Sell their cars | Switch to public transport | The second paragraph gives the example. | Drivers of fuel-efficient cars may travel further
? c | What does the writer conclude about pursuing efficiency despite the rebound effect? | *It is not futile and remains a highly cost-effective tool. | It is pointless because savings never reduce resource use. | It guarantees absolute emissions cuts without any policy support. | It should be abandoned in favour of higher energy prices alone. | The fourth paragraph clarifies that efficiency is not futile and remains a highly cost-effective tool when paired with complementary policies. | The implication is not that efficiency is futile.
? c | What does the broader lesson concern? | *The limits of technological solutions to social and economic problems | The superiority of coal | The failure of economics | The irrelevance of social choices | The last paragraph explains. | The broader lesson concerns the limits of technological solutions to problems that are also social and economic.

## Experts and the public | CO
Modern societies depend on expertise to a degree that would have astonished earlier generations. Few citizens can evaluate the safety of a vaccine, the stability of a bridge or the risks of a financial instrument; they must rely on specialists. Yet trust in experts has become a contested political issue, and the phrase "people have had enough of experts" has become emblematic of a broader scepticism.

Some of this scepticism is unwarranted. Expertise is not mere opinion: it rests on training, accumulated evidence and institutional checks such as peer review. Dismissing it wholesale can lead to costly errors, as when well-established medical advice is ignored.

Yet the relationship between experts and the public is more complex than a simple contrast between knowledge and ignorance. Experts can be wrong, particularly when they extend their authority beyond their field or when their models fail to anticipate unprecedented events. Financial crises that experts did not foresee, or official advice later reversed, have understandably damaged confidence.

Moreover, many public decisions involve not only technical questions but also value judgements. Experts can estimate the likely effects of a policy, but whether those effects are acceptable depends on priorities that citizens are entitled to weigh. When technical advice is presented as if it settled such questions, people may reasonably feel that democratic choice has been displaced.

A healthier relationship might involve greater candour from experts about uncertainty and the limits of their knowledge, clearer separation between evidence and values, and genuine public engagement. Trust, after all, is not owed unconditionally; it must be earned and maintained through transparency and a demonstrated willingness to acknowledge error.
? c | Why must citizens rely on specialists? | *Few can evaluate technical matters themselves | Experts are always right | Laws require it | Specialists forbid outside questions | The first paragraph explains. | they must rely on specialists.
? c | What does expertise rest on, according to the writer? | *Training, evidence and institutional checks | Personal opinion | Popularity | Political consensus | The second paragraph explains. | it rests on training, accumulated evidence and institutional checks such as peer review.
? c | What does the writer acknowledge about the reliability of experts? | *They can be wrong, especially beyond their own field or in unprecedented events. | They are infallible whenever their advice rests on peer review. | They never revise earlier official guidance once issued. | They can settle value judgements purely through technical models. | The third paragraph explicitly acknowledges that experts can be wrong, particularly outside their field or when models miss unprecedented events. | Experts can be wrong
? c | Besides technical questions, what do many public decisions involve? | *Value judgements | Peer review | Statistical error | Unconditional trust | The fourth paragraph points out that many public decisions involve value judgements about priorities alongside technical questions. | many public decisions involve not only technical questions but also value judgements.
? c | How does the writer say trust must be obtained? | *Earned through transparency and acknowledging error | Demanded by law | Given unconditionally | Secured by concealing uncertainty | The last paragraph concludes. | it must be earned and maintained through transparency and a demonstrated willingness to acknowledge error.

## In praise of idleness | DL
In 1930, the economist John Maynard Keynes predicted that within a century, technological progress would make his grandchildren's generation so prosperous that they would need to work only around fifteen hours a week. The central problem of the future, he suggested, would be how to use abundant leisure wisely.

Keynes was right about prosperity: in many countries, average incomes have multiplied since he wrote. He was wrong about work. Although average working hours fell for much of the twentieth century, the decline slowed, and in some professions hours have increased. Many people feel busier than ever.

Several explanations have been offered. Rising aspirations mean that as incomes grow, so do the goods and experiences people consider necessary. Status competition encourages people to work harder to maintain their relative position. In many professional occupations, long hours have become a marker of commitment and identity, so that being busy carries prestige. The gains from increased productivity have also been distributed unevenly, with many workers seeing little increase in real wages.

There is also a cultural dimension. Many societies attach moral value to work, viewing idleness with suspicion. Leisure itself has become increasingly productive: hobbies are monetised, exercise is tracked and holidays are optimised. Even rest is justified as a means of enhancing performance.

Some philosophers argue for reclaiming leisure as valuable in itself, not merely as recovery for further work. Activities pursued for their own sake, such as conversation, contemplation, play and creative pursuits, may be central to a fulfilling life. Whether societies could organise themselves to allow more such time is partly an economic question, but also a question of what they collectively value.
? c | How many hours a week did Keynes predict people would work? | *Around fifteen hours | Around thirty hours | Around forty hours | Around five hours | The first paragraph notes Keynes's 1930 prediction that rising prosperity would leave people needing to work only around fifteen hours a week. | they would need to work only around fifteen hours a week.
? c | What was Keynes right about? | *Prosperity | Working hours | Leisure | Falling incomes | The second paragraph explains. | Keynes was right about prosperity
? c | Why do long hours carry prestige in some professions? | *They have become a marker of commitment and identity | They are required by law | They pay overtime | They eliminate status competition | The third paragraph explains. | long hours have become a marker of commitment and identity
? c | How does the writer say leisure itself has changed in modern societies? | *It has become increasingly productive. | It has become completely unproductive and idle. | It has remained wholly separate from performance. | It has eliminated all moral suspicion of idleness. | The fourth paragraph observes that leisure itself has become increasingly productive, with hobbies monetised and rest framed as enhancing performance. | Leisure itself has become increasingly productive
? c | What do some philosophers argue? | *Leisure should be valued in itself | Leisure is a waste of time | Work is the only source of meaning | Rest matters only as recovery for work | The last paragraph explains. | Some philosophers argue for reclaiming leisure as valuable in itself

## Wellness for sale | HE
Few industries have grown as rapidly in recent decades as the wellness industry, which encompasses everything from organic juices and supplements to meditation apps, fitness trackers and luxury retreats. Its rhetoric is appealing: individuals are encouraged to take control of their health, reduce stress and optimise their bodies and minds.

Some aspects of this trend are clearly beneficial. Greater awareness of exercise, nutrition, sleep and mental health has encouraged healthier habits, and techniques such as mindfulness have shown modest benefits in some clinical studies.

Critics, however, identify troubling features. Much of what is sold as wellness rests on weak or non-existent evidence. Detox products, for example, claim to eliminate toxins that the liver and kidneys already process effectively. Expensive supplements are often unnecessary for people with balanced diets. The industry's language of purity and optimisation can foster anxiety, encouraging consumers to see their bodies as perpetual projects in need of improvement.

There is also a social critique. By framing health primarily as a matter of individual choice and consumption, the wellness industry may obscure structural determinants of health, such as income, housing, working conditions and access to healthcare. Those who can afford organic food, gym memberships and retreats may be healthier, but attributing this solely to personal discipline risks blaming those whose circumstances limit their options.

Furthermore, wellness can be co-opted by employers, who may offer meditation sessions while maintaining workloads that generate stress in the first place.

None of this means that personal efforts to improve health are misguided. The point is rather that wellness, properly understood, depends not only on individual purchases but on social conditions, and that claims made in its name deserve the same scrutiny as any other commercial promise.
? c | What does the wellness industry encompass? | *Products from juices and supplements to apps and retreats | Only hospitals | Only gyms | Only medical prescriptions | The first paragraph lists them. | which encompasses everything from organic juices and supplements to meditation apps, fitness trackers and luxury retreats.
? c | What criticism is made of detox products? | *They claim to remove toxins the body already processes | They are too cheap | They are proven effective | They are limited to hospital use | The third paragraph explains. | claim to eliminate toxins that the liver and kidneys already process effectively.
? c | How can the wellness industry's rhetoric affect how consumers view their bodies? | *It may encourage them to see their bodies as perpetual projects needing improvement. | It convinces them that their organs already process toxins effectively. | It teaches them to accept physical decline without seeking optimisation. | It shifts their focus entirely from personal habits to public housing. | The third paragraph warns that language of purity and optimisation can foster anxiety by encouraging consumers to treat their bodies as perpetual projects. | encouraging consumers to see their bodies as perpetual projects in need of improvement.
? c | Name one structural determinant of health mentioned. | *Working conditions | Mindfulness apps | Organic supplements | Personal discipline | The fourth paragraph cites working conditions alongside income, housing and access to healthcare as structural determinants of health. | such as income, housing, working conditions and access to healthcare.
? c | How might employers co-opt wellness? | *Offering meditation while keeping stressful workloads | Paying higher wages | Reducing hours | Eliminating stressful workloads | The fifth paragraph explains. | who may offer meditation sessions while maintaining workloads that generate stress in the first place.

## What we choose to remember | ED
Every society makes choices about what to remember. Monuments, street names, museums, commemorative days and school curricula all reflect decisions, often contested, about which events and individuals deserve public recognition. These decisions reveal as much about the present as about the past.

In recent years, debates about memorials have intensified in many countries. Statues honouring figures associated with slavery, colonialism or repression have been removed, relocated or reinterpreted, sometimes through official processes and sometimes by protesters. Supporters of removal argue that public monuments are not neutral historical records but expressions of honour, and that continuing to honour certain figures causes harm to communities affected by their actions.

Opponents warn of erasing history. They argue that removing statues may sanitise the past, making it easier to forget uncomfortable events rather than confronting them, and that judging historical figures by contemporary standards is anachronistic.

Historians often point out that the distinction between history and commemoration is crucial. A statue in a public square is not equivalent to a history book; it celebrates rather than explains. Removing a monument does not erase historical knowledge, which is preserved in archives, scholarship and education. Conversely, leaving monuments unchanged may perpetuate a partial version of history that omits those whose stories were never commemorated.

Alternatives to simple removal or preservation have emerged. Some monuments are accompanied by explanatory plaques providing context; others are moved to museums where they can be interpreted critically. New memorials are created to recognise previously neglected groups.

What these debates suggest is that collective memory is not fixed but continuously negotiated. Each generation must decide which values its public spaces should express, while engaging honestly with the full complexity of the past.
? c | What do decisions about memorials reveal, according to the writer? | *As much about the present as about the past | Nothing about the present | Only historical facts | Purely contemporary artistic taste | The first paragraph explains. | These decisions reveal as much about the present as about the past.
? c | How do supporters of removal view public monuments? | *As expressions of honour, not neutral records | As neutral history | As unimportant decorations | As harmless civic landmarks | The second paragraph explains. | public monuments are not neutral historical records but expressions of honour
? c | What criticism do opponents of statue removal make about applying modern moral judgements to the past? | *They argue it is anachronistic to judge historical figures by contemporary standards. | They contend that past figures should be judged strictly by today's values. | They claim contemporary standards are identical to those of earlier centuries. | They think present-day criteria reveal the full complexity of every era. | The third paragraph states that opponents of removing statues argue that judging historical figures by contemporary standards is anachronistic. | judging historical figures by contemporary standards is anachronistic.
? c | Where is historical knowledge preserved, according to historians? | *In archives, scholarship and education | Solely in public squares and street names | Exclusively on commemorative statues | Primarily in unrecorded oral protests | The fourth paragraph notes historians' point that removing monuments does not erase historical knowledge, which is preserved in archives, scholarship and education. | which is preserved in archives, scholarship and education.
? c | What do these debates suggest about collective memory? | *It is continuously negotiated | It is fixed forever | It is decided only by historians | It excludes contemporary values | The last paragraph concludes. | collective memory is not fixed but continuously negotiated.

## The quantified self | TE
Smartwatches count our steps, apps monitor our sleep, and devices track heart rate, calories, moods and menstrual cycles. The "quantified self" movement promises self-knowledge through numbers: by measuring our behaviour and bodies, we can understand ourselves better and improve our lives.

The appeal is understandable. Data can reveal patterns invisible to introspection, such as the link between late-night screen use and poor sleep. For people managing chronic conditions, continuous monitoring can provide genuinely valuable information. Feedback can also motivate: seeing a daily step count may encourage people to walk more.

Yet self-tracking raises questions that go beyond its practical benefits. One concerns the nature of the knowledge it produces. Numbers capture what is easily measurable, not necessarily what matters most. A sleep app may record duration and movement, but it cannot capture whether one feels rested, and users may come to trust the device more than their own perceptions, a phenomenon some researchers have linked to anxiety about sleep itself.

Another concern is motivation. Research on intrinsic motivation suggests that external rewards and measurements can sometimes undermine the enjoyment of activities pursued for their own sake. A walk undertaken to reach a target may become a task rather than a pleasure.

Privacy is a further issue. Health data collected by devices is highly sensitive, and users may not fully understand how it is stored, shared or used by companies, insurers or employers.

Self-tracking need not be harmful. Used thoughtfully, it can support health and self-understanding. But the promise of self-knowledge through data deserves scrutiny, since a life reduced to metrics may lose sight of experiences that cannot be counted.
? c | What does the quantified self movement promise? | *Self-knowledge through numbers | Freedom from technology | Free devices | Guaranteed data privacy | The first paragraph explains. | The "quantified self" movement promises self-knowledge through numbers
? c | What can data reveal that introspection cannot? | *Patterns such as the link between screen use and poor sleep | Feelings of rest | Future events | Unmeasurable personal experiences | The second paragraph explains. | such as the link between late-night screen use and poor sleep.
? c | What limitation of self-tracking numbers does the writer highlight? | *They capture what is easily measurable rather than necessarily what matters most. | They always measure what matters most, even if subjective feelings disagree. | They cannot record simple metrics such as step counts or sleep duration. | They consistently prevent users from noticing patterns like screen use. | The third paragraph argues that numbers capture what is easily measurable, not necessarily what matters most. | Numbers capture what is easily measurable, not necessarily what matters most.
? c | What can external measurements sometimes undermine? | *The enjoyment of activities pursued for their own sake | The accuracy of daily step counts and heart monitors | The management of chronic medical conditions | The privacy policies written by insurance companies | The fourth paragraph cites research indicating that external rewards and measurements can undermine intrinsic enjoyment of activities done for their own sake. | can sometimes undermine the enjoyment of activities pursued for their own sake.
? c | What is the writer's conclusion? | *Self-tracking can help but its promise deserves scrutiny | Self-tracking should be banned | Self-tracking is always harmful | Self-tracking captures everything that matters | The last paragraph concludes. | the promise of self-knowledge through data deserves scrutiny

## The search for the authentic | TR
Few words appear as frequently in travel writing and advertising as "authentic". Travellers seek authentic experiences: meals where locals eat, traditional crafts, villages untouched by tourism. The desire reflects a reaction against standardised tourism, against hotels and attractions that seem interchangeable from one country to the next.

Yet the pursuit of authenticity contains a paradox. Once a place becomes known as authentic, it attracts visitors, and their presence transforms it. Restaurants adapt menus, craftspeople produce souvenirs, and villages organise performances of traditions for audiences. The very search for the untouched contributes to its disappearance.

Sociologists have analysed how tourism creates "staged authenticity": performances of local culture designed to appear spontaneous and genuine. A traditional dance performed nightly for tourists may be a commercial production, though it may also sustain practices that would otherwise be lost and provide income for communities.

The concept of authenticity itself is problematic. It often assumes that cultures are static, that a "real" version exists in the past and that change represents corruption. But cultures have always evolved through contact and exchange. A dish adapted to new ingredients or a craft incorporating new techniques is not necessarily less authentic than its predecessors. Insisting that communities preserve traditions for visitors' benefit can even be a subtle form of condescension, denying them the right to modernise.

Perhaps a more useful approach is to shift the focus from the authenticity of the place to the quality of the encounter. Respectful curiosity, willingness to learn and fair economic exchange may matter more than finding the untouched. The question becomes not "Is this real?" but "Is this relationship fair and meaningful for both visitors and hosts?"
? c | What does the desire for authenticity react against? | *Standardised tourism | Local culture | Travel writing | Distinctive regional cuisine | The first paragraph explains. | The desire reflects a reaction against standardised tourism
? c | What is the paradox of seeking authenticity? | *Visitors' presence transforms the place they seek | Authentic places are always expensive | Travellers never find anything | Popular destinations remain completely unchanged | The second paragraph explains. | The very search for the untouched contributes to its disappearance.
? c | What do sociologists call performances designed to appear genuine? | *Staged authenticity | Standardised tourism | Cultural condescension | Fair exchange | The third paragraph refers to performances of local culture crafted for tourists to look spontaneous and genuine as "staged authenticity". | "staged authenticity"
? c | What does the writer say about how cultures change over time? | *They have always evolved through contact and exchange. | They have always remained static unless disturbed by tourists. | They exist in one pure version fixed in the distant past. | They invariably lose authenticity whenever they adopt new tools. | The fourth paragraph rejects the assumption that cultures are static, observing that they have always evolved through contact and exchange. | But cultures have always evolved through contact and exchange.
? c | What does the writer suggest focusing on instead? | *The quality and fairness of the encounter | Finding untouched places | Avoiding tourism | Preventing communities from modernising | The last paragraph explains. | shift the focus from the authenticity of the place to the quality of the encounter.

## Giving and power | MS
Large-scale philanthropy has a long history, but its scale today is unprecedented. Wealthy individuals and foundations direct billions of dollars to causes ranging from global health and education to scientific research and the arts. Many of these efforts have produced remarkable results, funding vaccines, research breakthroughs and programmes that have saved lives.

Why, then, has philanthropy attracted growing criticism? One concern is democratic accountability. When private donors fund public goods, they exercise influence over priorities that might otherwise be determined through democratic processes. A foundation may decide which diseases receive attention or which educational reforms are tested, yet it answers primarily to its founders rather than to the public it affects.

A second concern involves taxation. In many countries, donations receive tax relief, meaning that the public effectively subsidises private choices. Critics argue that if wealth were taxed and allocated democratically, priorities might differ.

A third critique questions whether philanthropy addresses root causes. Donations may alleviate problems while leaving untouched the economic structures that generate inequality. Some critics observe that the wealth funding philanthropy is sometimes accumulated through practices, such as aggressive tax avoidance or low wages, that contribute to the problems philanthropy seeks to solve.

Defenders respond that philanthropy can take risks that governments avoid, support unpopular or neglected causes and act more quickly than public institutions. Philanthropic funding has supported innovations later adopted by governments.

The debate is less about whether generosity is admirable than about the relationship between private wealth and public decision-making. Many observers argue that greater transparency, consultation with affected communities and acknowledgement of the limits of private influence could help philanthropy complement rather than substitute for democratic choice.
? c | What results has large-scale philanthropy produced? | *Vaccines, research breakthroughs and life-saving programmes | Higher taxes | Fewer schools | Eliminated structural inequality | The first paragraph explains. | funding vaccines, research breakthroughs and programmes that have saved lives.
? c | What is the democratic accountability concern? | *Foundations influence public priorities but answer mainly to their founders | Foundations are too small | Donors pay too much tax | Voters directly control foundation priorities | The second paragraph explains. | it answers primarily to its founders rather than to the public it affects.
? c | What is one consequence of granting tax relief on large philanthropic donations? | *The public effectively subsidises private philanthropic choices. | Foundations become directly accountable to voters for their spending. | Governments receive larger tax revenues to allocate democratically. | Donors lose all influence over which social problems are funded. | The third paragraph explains that tax relief on donations means the public effectively subsidises donors' private funding choices. | meaning that the public effectively subsidises private choices.
? c | What can philanthropy do that governments avoid, according to defenders? | *Take risks | Avoid public scrutiny | Guarantee democratic control | Eliminate root inequalities | The fifth paragraph states that defenders credit philanthropy with taking risks that governments avoid, alongside backing neglected causes. | philanthropy can take risks that governments avoid
? c | What do many observers argue could help philanthropy? | *Greater transparency and consultation with affected communities | More secrecy | Ending all donations | Replacing democratic decision-making | The last paragraph explains. | greater transparency, consultation with affected communities and acknowledgement of the limits of private influence

## The value of quiet | PT
Cities have always been noisy, but the character of urban sound has changed. The rumble of traffic, the whine of construction and the hum of air-conditioning units now form a constant background in many urban environments. Quiet, once taken for granted, has become a scarce resource, and its distribution is increasingly unequal.

Noise is not merely an annoyance. Prolonged exposure to traffic noise has been associated with sleep disturbance, elevated stress hormones, cardiovascular disease and impaired learning in children. Health authorities have identified environmental noise as a significant public health concern. Yet noise receives far less attention than air pollution, perhaps because its effects are less visible and its sources so familiar.

The burden falls unevenly. Housing near major roads, airports and industrial areas tends to be cheaper, so lower-income residents are often more exposed. Wealthier households can afford better insulation, quieter neighbourhoods or second homes in the countryside. Silence, in this sense, has become something that can be purchased.

There is also a cultural dimension. Some writers argue that modern life has eroded opportunities for quiet reflection, not only through environmental noise but through constant digital stimulation. Quiet spaces such as libraries, parks and places of worship offer refuge, and some cities have begun to designate and protect "quiet areas".

Reducing noise is technically feasible. Lower speed limits, quieter road surfaces, electric vehicles, noise barriers and urban design that separates residential areas from major roads can all help. Planting trees provides both acoustic and psychological benefits.

Recognising quiet as a public good, rather than a private luxury, might encourage policies that distribute it more fairly, ensuring that the restorative value of silence is available to all city dwellers.
? c | What has quiet become in many cities? | *A scarce and unequally distributed resource | Easy to find everywhere | Unimportant | Equally accessible to all residents | The first paragraph explains. | Quiet, once taken for granted, has become a scarce resource, and its distribution is increasingly unequal.
? c | Why may noise receive less attention than air pollution? | *Its effects are less visible and its sources familiar | It is harmless | It is cheaper to fix | It cannot be reduced technically | The second paragraph explains. | perhaps because its effects are less visible and its sources so familiar.
? c | How does exposure to urban noise typically affect lower-income residents? | *They are often more exposed to noise than wealthier households. | They are often less exposed to noise than affluent residents. | They usually face the same noise levels as rural second-home owners. | They rarely experience sleep disturbance from nearby road traffic. | The third paragraph notes that cheaper housing near major roads, airports and industry leaves lower-income residents more exposed to noise. | lower-income residents are often more exposed.
? c | What have some cities begun to designate and protect? | *Quiet areas | Industrial zones | High-speed roads | Private country retreats | The fourth paragraph reports that some cities have started designating and protecting "quiet areas" as refuges from urban noise. | some cities have begun to designate and protect "quiet areas".
? c | What does the writer suggest quiet should be recognised as? | *A public good | A private luxury | A cultural myth | An impossible ideal | The last paragraph concludes. | Recognising quiet as a public good, rather than a private luxury

## Paying for nature | EN
When a development project destroys a natural habitat, some governments now allow or require the developer to compensate by creating or restoring habitat elsewhere. This practice, known as biodiversity offsetting, aims to ensure "no net loss" of nature: losses in one place are balanced by gains in another.

The approach has an obvious appeal. It allows economic development to proceed while appearing to protect the environment, and it creates financial incentives for conservation. Developers may pay into funds that support restoration projects, and markets for "biodiversity credits" have begun to emerge.

Critics, however, raise fundamental objections. Ecosystems are not interchangeable commodities. An ancient woodland that has developed over centuries cannot be replaced by planting young trees elsewhere, which may take generations to provide comparable habitats, if they ever do. Many offset projects fail to deliver the promised gains, and monitoring is often inadequate.

There are also concerns about uncertainty and timing. The destruction of habitat is immediate and certain, while the benefits of restoration are delayed and uncertain. Species that depend on the lost habitat may disappear before the new habitat matures.

Moreover, offsetting may change how decisions are made. If developers know they can compensate for damage, they may be less inclined to avoid it in the first place. Conservationists therefore emphasise a "mitigation hierarchy": first avoid harm, then minimise it, then restore what can be restored, and only as a last resort offset what remains.

Offsetting, its defenders acknowledge, is imperfect. Properly designed and rigorously enforced, it may improve outcomes compared with no compensation. But it risks becoming a licence to destroy if it is treated as an easy substitute for protecting irreplaceable places.
? c | What does biodiversity offsetting aim to ensure? | *No net loss of nature | Complete prohibition of construction | Immediate maturity of young woodlands | Total elimination of biodiversity credits | The first paragraph states that biodiversity offsetting aims to ensure "no net loss" of nature by compensating for destroyed habitats elsewhere. | aims to ensure "no net loss" of nature
? c | Why do critics say ecosystems are not interchangeable? | *An ancient woodland cannot be replaced by planting young trees | Trees grow too quickly | All habitats are identical | New plantations mature within a few years | The third paragraph explains. | An ancient woodland that has developed over centuries cannot be replaced by planting young trees elsewhere
? c | What timing problem do critics raise? | *Destruction is immediate while restoration benefits are delayed and uncertain | Restoration is too fast | Destruction is slow | Restored habitats mature before species suffer | The fourth paragraph explains. | The destruction of habitat is immediate and certain, while the benefits of restoration are delayed and uncertain.
? c | Where does offsetting belong in conservationists' "mitigation hierarchy"? | *As a last resort after avoiding, minimising and restoring harm | As the very first step before any construction begins | As an interchangeable substitute for protecting ancient woodlands | As a routine alternative to minimising environmental damage | The fifth paragraph explains that the mitigation hierarchy treats offsetting strictly as a last resort after avoiding, minimising and restoring harm. | only as a last resort offset what remains.
? c | What risk does the writer identify? | *Offsetting becoming a licence to destroy | Too much protection | Developers paying too little tax | Strict rules preventing economic development | The last paragraph concludes. | it risks becoming a licence to destroy

## Medicine and uncertainty | HE
Patients often expect medicine to provide certainty: a definitive diagnosis, a clear prognosis, a treatment that will work. Yet uncertainty is intrinsic to medical practice. Symptoms are often ambiguous, tests produce false positives and false negatives, and the same treatment may help one patient and harm another.

Medical decisions therefore involve judgements about probability. A test with high accuracy may still produce misleading results when used to screen for rare conditions, since false positives can outnumber true cases. Understanding such statistics is notoriously difficult; studies have found that many people, including some healthcare professionals, misinterpret them.

How doctors communicate uncertainty matters greatly. Some patients prefer clear recommendations; others want detailed information about risks and alternatives. Research suggests that presenting probabilities in natural frequencies, such as "ten out of a hundred people", is more readily understood than percentages.

There are also cultural and institutional pressures. Doctors may order additional tests or treatments to avoid missing a diagnosis or to protect themselves against legal claims, a practice known as defensive medicine. While understandable, this can expose patients to unnecessary procedures, anxiety and costs.

The movement towards shared decision-making seeks to address these issues. Rather than doctors simply instructing patients, the approach involves discussing options, evidence and uncertainty openly, and taking into account patients' values and preferences. A patient weighing treatment options for a slow-growing condition, for example, might reasonably choose differently from another patient with the same diagnosis.

Acknowledging uncertainty can feel uncomfortable for both doctors and patients. Yet honesty about what is not known may strengthen trust, and may lead to decisions that better reflect what matters to individual patients.
? c | What do patients often expect from medicine? | *Certainty | Uncertainty | Long waits | Ambiguity | The first paragraph explains. | Patients often expect medicine to provide certainty
? c | Why may accurate screening tests mislead for rare conditions? | *False positives can outnumber true cases | Tests are always wrong | Rare conditions cannot be tested | True cases always outnumber false results | The second paragraph explains. | false positives can outnumber true cases.
? c | What format of probabilities is more readily understood than percentages? | *Natural frequencies | Diagnostic anecdotes | Legal disclaimers | Defensive screenings | The third paragraph notes research showing that presenting probabilities as natural frequencies, such as "ten out of a hundred people", is easier to understand than percentages. | presenting probabilities in natural frequencies
? c | What unwanted consequence can defensive medicine have for patients? | *It can expose them to unnecessary procedures, anxiety and costs. | It eliminates diagnostic ambiguity in rare medical conditions. | It reduces healthcare expenses by avoiding extra testing. | It prevents doctors from misinterpreting screening statistics. | The fourth paragraph explains that ordering extra tests or treatments for legal protection can expose patients to unnecessary procedures, anxiety and costs. | this can expose patients to unnecessary procedures, anxiety and costs.
? c | What does shared decision-making involve? | *Discussing options and uncertainty while considering patients' values | Doctors deciding alone | Patients deciding without information | Concealing uncertainty to protect confidence | The fifth paragraph explains. | discussing options, evidence and uncertainty openly, and taking into account patients' values and preferences.

## Moral luck | PF
Imagine two drivers who have both drunk too much and both drive home. One reaches home safely; the other, through no additional fault, hits a child who runs into the road. Most people judge the second driver far more harshly, and the law typically punishes the second driver more severely. Yet their choices and intentions were identical. The difference lies entirely in circumstances beyond their control.

Philosophers call this phenomenon moral luck. It challenges a widely held intuition that people should be judged only for what is within their control. If we take this intuition seriously, the two drivers deserve the same blame. If we take our actual judgements seriously, outcomes matter morally even when they depend on luck.

The problem extends further. Our characters are shaped by genes, upbringing and experiences we did not choose. Whether we face situations that test our moral courage, such as living under an oppressive regime, is largely a matter of circumstance. Some people who behaved badly in difficult times might have lived blameless lives elsewhere, and some who appear virtuous have simply never been tested.

Different responses have been proposed. Some philosophers argue that we should revise our judgements to focus solely on intentions and choices. Others maintain that outcomes legitimately affect moral assessment and that luck is an unavoidable feature of moral life.

Whatever position one adopts, reflection on moral luck may encourage a degree of humility. Recognising that our own good conduct may owe something to fortune could temper harsh judgements of others, while still holding people responsible for the choices they genuinely make.
? c | Why do people judge the second driver more harshly? | *Because of the outcome, though the choices were identical | Because the second driver drank more | Because the second driver was faster | Because the second driver intended harm | The first paragraph explains. | The difference lies entirely in circumstances beyond their control.
? c | What do philosophers call this phenomenon? | *Moral luck | Moral courage | Legal fault | Blameless choice | The second paragraph names the judgement of people based on outcomes beyond their control "moral luck". | Philosophers call this phenomenon moral luck.
? c | Which intuition does moral luck challenge? | *That people should be judged only for what they control | That outcomes never matter | That laws are always fair | That intentions never affect moral judgement | The second paragraph explains. | people should be judged only for what is within their control.
? c | What does the writer suggest about some people who appear morally virtuous? | *They may simply never have faced circumstances that tested them. | They have consistently resisted oppressive regimes throughout their lives. | They deliberately forged their moral character independently of upbringing. | They would inevitably behave blamelessly under any extreme hardship. | The third paragraph points out that moral tests depend largely on circumstance, so some seemingly virtuous people have simply never been tested. | some who appear virtuous have simply never been tested.
? c | What may reflection on moral luck encourage? | *Humility | Harsher judgements | Ignoring responsibility | Moral arrogance | The last paragraph concludes. | reflection on moral luck may encourage a degree of humility.

## The novel in an age of distraction | ED
Periodically, critics announce the death of the novel. Film, television and now digital media, they argue, have displaced long-form fiction as the dominant form of storytelling. Surveys in several countries suggest that the proportion of people reading books for pleasure has declined, particularly among young people, and many readers report difficulty sustaining concentration on long texts.

Yet the novel has proved resilient. Millions of books are still sold each year, book clubs flourish, and online communities devoted to reading have introduced new audiences to literature. Some genres, such as young adult fiction, have experienced remarkable growth, partly fuelled by social media.

Defenders of the novel argue that it offers something other media cannot easily replicate. Reading a novel requires sustained attention and imaginative participation: readers construct characters and settings in their minds and inhabit others' perspectives over extended periods. Some research suggests that reading literary fiction may enhance the ability to understand others' thoughts and feelings, though these findings remain debated.

The novel's form also allows for interiority, the representation of characters' inner lives, in ways that visual media find difficult. A novel can move fluidly between memory, perception and reflection, rendering consciousness itself.

Concerns about attention may nonetheless be justified. Habits of rapid scrolling and multitasking may make deep reading more difficult, and some educators worry that students increasingly encounter literature through summaries rather than complete texts.

Perhaps the novel's future depends less on competition with other media than on whether societies continue to value the capacities it cultivates: patience, empathy and the willingness to dwell within complexity. In an age of distraction, these may be more valuable than ever.
? c | What do critics periodically announce? | *The death of the novel | The end of film | The rise of poetry | The decline of visual media | The first paragraph explains. | critics announce the death of the novel.
? c | What has helped some genres grow? | *Social media | Television advertising | Government funding | Stricter school testing | The second paragraph explains. | partly fuelled by social media.
? c | What is the current status of research suggesting that literary fiction improves understanding of others' minds? | *The findings remain debated rather than definitively settled. | Studies have definitively proved a causal link beyond dispute. | Researchers have unanimously dismissed any connection to empathy. | Scientists found that visual media builds stronger empathy than novels. | The third paragraph states that although some studies link literary fiction to understanding others' thoughts and feelings, those findings remain debated. | though these findings remain debated.
? c | What term describes the representation of characters' inner lives? | *Interiority | Resilience | Multitasking | Concentration | The fourth paragraph identifies "interiority" as the novel's capacity to represent characters' inner lives and consciousness. | The novel's form also allows for interiority
? c | What may the novel's future depend on, according to the writer? | *Whether societies value the capacities it cultivates | Competition with television | Lower book prices | Replacing long texts with summaries | The last paragraph concludes. | whether societies continue to value the capacities it cultivates

## Whose recipe? | FD
Few subjects provoke as much passion as food authenticity. Debates rage over the correct ingredients for a classic dish, whether a restaurant serving a cuisine should be run by people from that culture and whether adapting recipes for new audiences constitutes innovation or betrayal.

Food is intimately tied to identity. For migrant communities, preserving culinary traditions can be a way of maintaining connection to a homeland and passing heritage to children. When outsiders adopt, adapt or profit from these traditions, particularly when the originating communities faced discrimination for the same foods, resentment can be understandable. Accusations of cultural appropriation in food often reflect broader concerns about power, recognition and economic opportunity.

Yet culinary history complicates claims of authenticity. Most cuisines are products of exchange. Tomatoes, chillies and potatoes, now central to many national cuisines, arrived from the Americas only a few centuries ago. Many "traditional" dishes emerged from poverty, migration, trade or colonial encounters, and have continually evolved.

Some scholars argue that authenticity is less a property of a dish than a relationship of respect. Adaptation is not inherently problematic; the questions concern credit, understanding and economic fairness. Does a chef acknowledge the origins of a dish? Do the communities that developed a cuisine share in its commercial success? Is the dish presented with knowledge or caricature?

Others caution against policing food too strictly. Insisting that people cook only within their own heritage would impoverish culinary life and ignore the creativity that has always characterised cooking.

The debate ultimately reflects tensions between celebrating cultural exchange and addressing inequalities in who benefits from it. Food, in this sense, is never only about taste.
? c | Why is food important for migrant communities? | *It maintains connection to a homeland and heritage | It is cheaper | It attracts tourists | It guarantees commercial success | The second paragraph explains. | preserving culinary traditions can be a way of maintaining connection to a homeland
? c | What does culinary history show about cuisines? | *Most are products of exchange | They never change | They come from one place | They reject imported ingredients | The third paragraph explains. | Most cuisines are products of exchange.
? c | What does culinary history reveal about ingredients like tomatoes and chillies? | *They arrived from the Americas only a few centuries ago. | They have always belonged to every national cuisine from antiquity. | They spread globally without migration, trade or colonial contact. | They remain confined solely to restaurants run by American chefs. | The third paragraph notes that tomatoes, chillies and potatoes reached many national cuisines from the Americas only a few centuries ago. | arrived from the Americas only a few centuries ago.
? c | According to some scholars, authenticity is less a property of a dish than what? | *A relationship of respect | A strict adherence to original recipes | A prohibition against outside chefs | A fixed memory of ancestral poverty | The fourth paragraph notes that some scholars define authenticity less as a fixed property of a dish than as a relationship of respect. | authenticity is less a property of a dish than a relationship of respect.
? c | What does the writer conclude about food? | *It is never only about taste | It should never be adapted | Authenticity is easy to define | Cultural exchange benefits all communities equally | The last paragraph concludes. | Food, in this sense, is never only about taste.

## The animal question | AN
How should humans treat other animals? For most of history, the dominant view in many cultures was that animals existed for human use, lacking the moral status that would make their suffering a matter of serious concern. That view has been increasingly challenged, both by philosophical arguments and by scientific evidence about animal minds.

The philosopher Jeremy Bentham argued in the eighteenth century that the relevant question about animals was not whether they could reason or talk, but whether they could suffer. If suffering matters morally, then the suffering of animals cannot be dismissed simply because they belong to another species.

Scientific research has strengthened this argument. Studies indicate that many animals experience pain and fear, and that some display complex emotional and social lives. Evidence of sentience has led some governments to recognise animals formally as sentient beings in law, extending such recognition in some cases to invertebrates such as octopuses.

Yet translating these insights into practice raises difficult questions. Industrial farming, which supplies most meat consumed globally, often involves conditions that cause significant suffering, yet it also provides affordable food for billions. Medical research using animals has contributed to treatments that save human lives. Different ethical frameworks yield different conclusions: some argue for improving welfare standards, others for abolishing the use of animals altogether.

Cultural traditions add further complexity. Practices involving animals carry deep meaning in many communities, and criticism from outsiders may be perceived as cultural imperialism.

What seems increasingly clear is that the question of animal welfare can no longer be treated as marginal. Greater knowledge of animal minds places a corresponding responsibility on societies to justify how animals are treated.
? c | What was the dominant historical view of animals in many cultures? | *That they existed for human use | That they had equal rights | That they were sacred | That they held full moral status | The first paragraph explains. | animals existed for human use
? c | According to Bentham, what was the relevant question about animals? | *Whether they could suffer | Whether they could reason | Whether they could talk | Whether they supplied affordable food | The second paragraph notes Jeremy Bentham's argument that the morally relevant question about animals is not reason or speech, but whether they could suffer. | but whether they could suffer.
? c | What has scientific evidence of sentience led some governments to do? | *Formally recognise animals as sentient beings in law | Ban all farming | Stop medical research | Exclude octopuses from legal protection | The third paragraph explains. | has led some governments to recognise animals formally as sentient beings in law
? c | How do ethical frameworks compare in their conclusions about the human use of animals? | *Different frameworks yield different conclusions. | All frameworks demand abolishing animal use. | Every framework defends industrial farming. | Rival frameworks share one single standard. | The fourth paragraph observes that different ethical frameworks yield different conclusions, ranging from better welfare standards to abolition. | Different ethical frameworks yield different conclusions
? c | What does greater knowledge of animal minds place on societies? | *A responsibility to justify how animals are treated | No new obligations | A duty to stop eating | Permission to treat welfare as marginal | The last paragraph concludes. | places a corresponding responsibility on societies to justify how animals are treated.

## Fearing the wrong things | HE
People are notoriously poor at assessing risks. Many fear flying more than driving, though driving is statistically far more dangerous per kilometre travelled. Rare but dramatic threats, such as shark attacks or terrorism, often provoke greater anxiety than common but mundane dangers, such as heart disease or household accidents.

Psychologists have identified several reasons for these discrepancies. People judge risks partly by how easily examples come to mind, a mental shortcut known as the availability heuristic. Vivid, widely reported events are easily recalled, making them seem more frequent than they are. Risks that are unfamiliar, uncontrollable or catastrophic tend to be perceived as more frightening than those that are familiar, voluntary or spread over time.

Emotion also plays a central role. Feelings of dread or outrage can amplify perceived risks, while familiarity and perceived benefits can diminish them. People who enjoy an activity, such as skiing, may underestimate its dangers.

Media coverage reinforces these tendencies. News naturally focuses on unusual events, so rare dangers receive disproportionate attention, while chronic risks that kill far more people receive little.

These biases have practical consequences. They influence personal decisions, such as whether to vaccinate or what transport to use, and public policy, when resources are directed towards highly visible threats rather than those causing greater harm.

Yet it would be simplistic to dismiss public perceptions as irrational. Concerns about fairness, control and trust in institutions are legitimate considerations that statistics alone do not capture. Effective risk communication therefore requires not only presenting accurate numbers but understanding the values and emotions that shape how people respond to them.
? c | Which is statistically more dangerous per kilometre, according to the text? | *Driving | Flying | They are equal | Statistics cannot compare them | The first paragraph explains. | driving is statistically far more dangerous per kilometre travelled.
? c | What is the mental shortcut of judging risks by how easily examples come to mind called? | *The availability heuristic | Chronic risk aversion | Emotional amplification | Statistical probability | The second paragraph identifies the mental shortcut of estimating risk by how readily examples come to mind as the availability heuristic. | a mental shortcut known as the availability heuristic.
? c | Which risks tend to seem more frightening? | *Unfamiliar, uncontrollable or catastrophic ones | Familiar and voluntary ones | Risks spread over time | Common and mundane dangers | The second paragraph explains. | Risks that are unfamiliar, uncontrollable or catastrophic tend to be perceived as more frightening
? c | How does the writer view dismissing public perceptions of risk as irrational? | *As simplistic, since values like fairness and trust also matter | As accurate, since numbers capture every legitimate public concern | As essential, because emotions never influence statistical risk | As justified, because public fears reflect pure statistical ignorance | The final paragraph explains that dismissing public risk perceptions as irrational would be simplistic because values such as fairness, control and trust matter. | it would be simplistic to dismiss public perceptions as irrational.
? c | What does effective risk communication require? | *Accurate numbers and understanding of values and emotions | Only statistics | Ignoring emotions | Dismissing public concerns as irrational | The last paragraph concludes. | not only presenting accurate numbers but understanding the values and emotions that shape how people respond to them.

## Architecture and power | HF
Buildings are not merely functional shelters; they communicate. The grand staircases, columns and domes of government buildings, palaces and banks were designed to impress, conveying authority, permanence and wealth. Architecture has long served as an instrument of power, shaping not only how people move through space but how they perceive institutions.

Rulers throughout history have used monumental architecture to assert legitimacy. Vast squares designed for parades, imposing ministries and symbolic capitals built from scratch have expressed political ideologies in stone and concrete. The scale of such structures can make individuals feel small in relation to the state.

Power also operates through less conspicuous design. Urban planners in the nineteenth century widened streets partly to improve sanitation and traffic, but also, some historians argue, to make it harder for protesters to build barricades. The layout of prisons, schools and workplaces can facilitate surveillance and control, a theme explored by philosophers who described how architecture can encourage people to discipline themselves by making them feel constantly observed.

In contemporary cities, so-called "hostile architecture", such as benches with dividers or spikes on ledges, discourages certain uses of public space, often targeting homeless people. Critics argue that such design excludes vulnerable groups while avoiding open debate about social problems.

Architecture can also express democratic values. Parliaments with glass walls aim to symbolise transparency; public libraries and squares can offer spaces accessible to all. Participatory design processes involve communities in shaping their environments.

Recognising that architecture embodies values encourages critical attention to the built environment. The question is not only whether buildings are beautiful or functional, but whose interests they serve and what relationships between people and power they reinforce.
? c | What did grand government buildings traditionally convey? | *Authority, permanence and wealth | Equality | Humility | Simplicity and informality | The first paragraph explains. | conveying authority, permanence and wealth.
? c | Why, according to some historians, were nineteenth-century streets widened? | *Partly to make barricades harder to build | Only for decoration | To create parks | To make public protests easier | The third paragraph explains. | to make it harder for protesters to build barricades.
? c | What is design that discourages certain uses of public space called? | *Hostile architecture | Monumental architecture | Participatory design | Democratic symbolism | The fourth paragraph refers to designs like spiked ledges and divided benches that deter certain uses of public space as "hostile architecture". | so-called "hostile architecture"
? c | What do glass-walled parliament buildings aim to symbolise? | *Transparency | Surveillance | Exclusion | Permanence | The fifth paragraph cites parliaments with glass walls as architecture intended to symbolise transparency. | Parliaments with glass walls aim to symbolise transparency
? c | What question does the writer say we should ask about buildings? | *Whose interests they serve | Only whether they are beautiful | How tall they are | How cheaply they were built | The last paragraph concludes. | whose interests they serve

## Fairness and the body | HS
Sport is built on a paradox. It celebrates exceptional physical abilities, many of which are partly inherited, while insisting on fair competition. Elite athletes often possess genetic advantages, such as unusual height, lung capacity or muscle composition, that most people could never acquire through training. These advantages are generally accepted as part of what makes champions.

Yet some forms of difference have become intensely controversial. Questions about eligibility in categories divided by sex have generated difficult debates involving athletes with naturally high levels of certain hormones and transgender athletes. Sports organisations have struggled to develop rules that balance inclusion, fairness and athletes' rights, and their decisions have been challenged in courts and criticised from multiple directions.

Technology raises related questions. Advanced equipment, such as running shoes with carbon plates or high-tech swimsuits, has contributed to record-breaking performances, prompting governing bodies to set limits. The line between legitimate innovation and unfair advantage is often contested.

Doping presents a clearer prohibition but similar underlying tensions. The ban on performance-enhancing drugs rests partly on health concerns and partly on the idea that sport should reflect natural ability and effort. Yet the boundary between permitted interventions, such as altitude training, and prohibited ones is not always philosophically obvious.

These debates reveal that fairness in sport is not a simple matter of identical conditions. Sport categories, rules and technologies are human constructions that reflect choices about which differences matter. Different sports may reasonably draw different lines.

What is required, many argue, is transparency about the values guiding such decisions, reliance on the best available evidence and respect for the dignity of athletes whose bodies become the subject of public scrutiny.
? c | What paradox is sport built on? | *Celebrating partly inherited abilities while insisting on fair competition | Rewarding effort only | Ignoring talent | Rejecting natural genetic differences | The first paragraph explains. | It celebrates exceptional physical abilities, many of which are partly inherited, while insisting on fair competition.
? c | Which advantages are generally accepted? | *Genetic advantages such as height and lung capacity | Performance-enhancing drugs | Illegal equipment | Unequal starting rules | The first paragraph explains. | These advantages are generally accepted as part of what makes champions.
? c | What does the writer say about the boundary between permitted interventions like altitude training and prohibited doping? | *It is not always philosophically obvious. | It is always completely obvious in practice. | It depends solely on athletic equipment rules. | It removes all tension over natural ability. | The fourth paragraph notes that the boundary between permitted practices like altitude training and banned doping is not always philosophically obvious. | is not always philosophically obvious.
? c | Name one example of advanced equipment mentioned. | *Running shoes with carbon plates | Altitude-simulation chambers | Hormone-regulating supplements | Artificial lung enhancers | The third paragraph explicitly cites running shoes with carbon plates alongside high-tech swimsuits as examples of advanced equipment. | such as running shoes with carbon plates or high-tech swimsuits
? c | What do many argue is required? | *Transparency about values, evidence and respect for athletes | Identical rules for all sports | Banning all technology | Secrecy around rule decisions | The last paragraph concludes. | transparency about the values guiding such decisions
"""

PASSAGES["C2"] += """
## The erosion of trust | CO
Surveys in many democracies have recorded a long-term decline in public trust in institutions: governments, parliaments, the press, banks and, in some cases, scientific bodies. The causes are debated, but the consequences are widely regarded as serious. Societies function more smoothly when citizens believe that institutions are broadly competent and act in good faith; when that belief erodes, cooperation becomes harder and polarisation more likely.

Several explanations compete. One emphasises institutional failure. Financial crises, scandals and policy errors have given citizens concrete reasons for scepticism, and distrust may in such cases be a rational response rather than a pathology. A second points to economic change: communities that experienced industrial decline and stagnant wages may feel that institutions served others' interests rather than theirs. A third focuses on the information environment. Fragmented media and social networks expose people to a constant stream of criticism, conspiracy theories and outrage, while traditional gatekeepers have lost authority.

It is worth distinguishing between healthy scepticism and corrosive cynicism. Democratic systems depend on citizens questioning those in power; unconditional trust would be neither possible nor desirable. Cynicism, by contrast, assumes bad faith regardless of evidence, making it impossible for institutions to regain confidence even when they perform well.

Rebuilding trust is notoriously difficult, since it is lost quickly and recovered slowly. Research suggests that transparency, consistency and visible accountability matter more than public relations. Institutions that acknowledge mistakes, explain decisions and involve citizens in deliberation may be more credible than those that project infallibility.

Ultimately, trust cannot be demanded; it must be earned through conduct. Yet citizens also bear some responsibility for distinguishing between justified criticism and blanket suspicion, lest scepticism harden into a refusal to believe anything at all.
? c | Why do societies function more smoothly with trust? | *Cooperation becomes easier | Taxes are lower | Laws are fewer | Criticism disappears entirely | The first paragraph explains. | when that belief erodes, cooperation becomes harder
? c | According to the first explanation, how might distrust be understood? | *As a rational response to institutional failure | As a mental illness | As unrelated to events | As an irrational overreaction | The second paragraph explains. | distrust may in such cases be a rational response rather than a pathology.
? c | What does the writer think about citizens placing unconditional trust in democratic institutions? | *It would be neither possible nor desirable. | It is essential for preventing social polarisation. | It is preferable to questioning those in power. | It can be restored simply through public relations. | The third paragraph argues that democracies depend on citizens questioning power, so unconditional trust would be neither possible nor desirable. | unconditional trust would be neither possible nor desirable.
? c | What assumes bad faith regardless of evidence? | *Cynicism | Healthy scepticism | Visible accountability | Rational pathology | The third paragraph distinguishes healthy scepticism from cynicism, which assumes bad faith regardless of evidence. | Cynicism, by contrast, assumes bad faith regardless of evidence
? c | According to research, what matters more than public relations in rebuilding trust? | *Transparency, consistency and accountability | Advertising | Silence | Projecting infallibility | The fourth paragraph explains. | transparency, consistency and visible accountability matter more than public relations.

## In defence of useless knowledge | ED
In 1939, the American educator Abraham Flexner published an essay with a deliberately provocative title, defending research pursued out of curiosity rather than for practical application. Many of the most transformative discoveries, he argued, emerged from investigations that seemed useless at the time. The mathematics underlying modern computing and the physics that eventually made electricity and radio possible were not developed with such applications in mind.

The argument remains relevant. Funding for research is increasingly tied to expected impact, with scientists required to specify the practical benefits their work will produce. The rationale is understandable: public money should serve public purposes, and societies face urgent problems that applied research can address.

Yet critics of this trend argue that demanding predictable impact misunderstands how discovery works. Breakthroughs are often unforeseeable, arising from unexpected results, connections between distant fields or questions pursued for their own sake. Research designed solely to meet specified goals may be efficient at incremental improvements but poorly suited to producing radical innovations.

There is also a broader case for curiosity-driven inquiry that does not rest on eventual utility at all. Understanding the origins of the universe, the structure of ancient languages or the behaviour of distant stars may enrich human life in ways that resist economic measurement, much as art and music do.

None of this implies that applied research is less valuable. Most systems of research funding seek a balance between both forms. The question is whether pressure for immediate results is eroding the space for open-ended investigation on which future applications may ultimately depend.

Flexner's point, in essence, was that usefulness is often visible only in hindsight. A society that funds only what it already knows to be useful may limit its capacity to discover what it does not yet know it needs.
? c | What did Flexner defend? | *Research pursued out of curiosity | Only applied research | Cutting science funding | Requiring immediate practical outcomes | The first paragraph explains. | defending research pursued out of curiosity rather than for practical application.
? c | What is increasingly required of scientists, according to the writer? | *To specify the practical benefits of their work | To work without funding | To avoid applications | To explore topics without practical goals | The second paragraph explains. | scientists required to specify the practical benefits their work will produce.
? c | What do critics of impact-driven funding argue about major scientific breakthroughs? | *They are often unforeseeable rather than predictable. | They are usually predictable when goals are specified beforehand. | They arise exclusively from short-term applied investigations. | They depend solely on incremental improvements within one field. | The third paragraph states that critics view major breakthroughs as often unforeseeable rather than reliably predictable in advance. | Breakthroughs are often unforeseeable
? c | What does the writer compare curiosity-driven inquiry to, in terms of enriching life? | *Art and music | Computing and radio | Applied engineering and commerce | Public funding and policy | The fourth paragraph compares the non-economic enrichment offered by curiosity-driven inquiry to that of art and music. | much as art and music do.
? c | What was Flexner's point, in essence? | *Usefulness is often visible only in hindsight | Research is always useless | Only applied research matters | Discoveries can always be predicted beforehand | The last paragraph concludes. | usefulness is often visible only in hindsight.

## Plain words, fair dealings | CO
Official documents have long been notorious for their impenetrable language. Legal contracts, insurance policies, tax guidance and government forms are frequently written in dense, technical prose that many readers struggle to understand. The plain language movement argues that this is not a trivial matter of style but a question of fairness.

When people cannot understand documents that affect their rights and obligations, they are disadvantaged. They may sign contracts without grasping their implications, fail to claim benefits to which they are entitled or miss deadlines they did not realise existed. Complex language tends to favour those with greater education, time or access to professional advice, reinforcing existing inequalities.

Defenders of technical language argue that precision sometimes requires complexity. Legal terms have established meanings refined over centuries, and simplifying them risks ambiguity that could lead to disputes. Specialists writing for other specialists may legitimately use terminology unfamiliar to outsiders.

Plain language advocates respond that clarity and precision are not opposites. Many documents are complex not because their content requires it but because of habit, defensive caution or a belief that formality conveys authority. Studies of documents rewritten in plain language have found that readers understand them better, make fewer errors and, in some cases, organisations receive fewer queries and complaints.

Several governments have adopted plain language policies, requiring public documents to be written so that intended readers can find, understand and use the information they need. Some legal systems have also sought to simplify consumer contracts.

The movement raises a broader point about the relationship between language and power. Those who control the terms in which information is presented shape who can participate fully in civic and economic life. Clear communication, from this perspective, is a matter of democratic access.
? c | What does the plain language movement argue? | *Impenetrable language is a question of fairness | Style does not matter | All documents should be longer | Dense wording protects ordinary readers | The first paragraph explains. | this is not a trivial matter of style but a question of fairness.
? c | Who tends to benefit from complex language? | *Those with more education, time or access to advice | Everyone equally | People with less education | Readers without legal training | The second paragraph explains. | Complex language tends to favour those with greater education, time or access to professional advice
? c | What defence do supporters of technical legal language offer for its complexity? | *That precision sometimes requires complexity | That simplifying legal prose prevents specialists from reading it | That deliberate ambiguity is always preferable to precise terms | That complex prose ensures lay readers never need professional advice | The third paragraph notes that defenders of technical language argue precision sometimes requires complexity to avoid ambiguity. | precision sometimes requires complexity.
? c | What did studies find about documents rewritten in plain language? | *That readers understand them better and make fewer errors | That readers struggle more to grasp their legal obligations | That organisations receive significantly more queries and complaints | That readers miss crucial deadlines more frequently than before | The fourth paragraph reports that rewriting documents in plain language helps readers understand them better, make fewer errors and sometimes reduces queries. | readers understand them better, make fewer errors
? c | How does the writer ultimately frame clear communication? | *As a matter of democratic access | As a matter of taste | As unnecessary | As an obstacle to precision | The last paragraph concludes. | Clear communication, from this perspective, is a matter of democratic access.

## Growth without end? | MS
For decades, economic growth has been treated as the primary measure of national success. Rising output has funded improvements in health, education and living standards, and governments of all political persuasions have pursued it. Yet a growing body of scholars questions whether perpetual growth is compatible with the planet's ecological limits.

The central concern is that economic activity has historically been closely linked to resource use and emissions. Proponents of "green growth" argue that this link can be broken: through renewable energy, efficiency and a shift towards services, economies can continue to grow while reducing their environmental impact. Some countries have indeed achieved growth alongside falling emissions.

Critics, associated with a movement sometimes called "degrowth", contend that such decoupling has not occurred quickly enough or on a sufficient scale to meet climate targets. They argue that wealthy countries should deliberately reduce material consumption and production, focusing instead on wellbeing, equality and sustainability. Policies might include shorter working hours, investment in public services and limits on resource-intensive goods.

Opponents of degrowth raise serious objections. Reduced growth could lead to unemployment, fiscal crises and social instability, since many institutions, including pension systems, are designed around expanding economies. Billions of people in poorer countries still need economic development to escape poverty. Critics also question whether democratic electorates would accept reduced consumption.

Between these positions lie proposals to redefine prosperity, measuring progress through indicators of wellbeing and environmental health rather than output alone.

The debate ultimately concerns not only economics but values: what kind of life societies consider good, and how the costs and benefits of economic change should be distributed between rich and poor, present and future generations.
? c | What do proponents of green growth argue? | *Growth can be decoupled from environmental impact | Growth must stop | Emissions cannot be reduced | Efficiency fails to lower emissions | The second paragraph explains. | Proponents of "green growth" argue that this link can be broken
? c | What do degrowth supporters argue wealthy countries should do? | *Deliberately reduce material consumption and production | Increase consumption | Ignore wellbeing | Lengthen average working hours | The third paragraph explains. | wealthy countries should deliberately reduce material consumption and production
? c | What economic risks do opponents warn that reduced growth could trigger? | *Unemployment, fiscal crises and social instability | Rising emissions and rapid resource depletion | Shorter working hours and higher pension surpluses | Excessive consumption in wealthier democracies | The fourth paragraph states that opponents of degrowth warn reduced growth could lead to unemployment, fiscal crises and social instability. | Reduced growth could lead to unemployment, fiscal crises and social instability
? c | Who still needs economic development to escape poverty? | *Billions of people in poorer countries | Electorates in the wealthiest democracies | Retirees relying on expanding pensions | Advocates of shorter working weeks | The fourth paragraph emphasises that billions of people in poorer countries still need economic development to escape poverty. | Billions of people in poorer countries still need economic development to escape poverty.
? c | What does the debate ultimately concern, according to the writer? | *Values about what kind of life is good | Only technical economics | Only taxation | Purely accounting methods | The last paragraph concludes. | The debate ultimately concerns not only economics but values

## Digital afterlives | TE
When people die, they now leave behind not only possessions and memories but vast digital traces: social media profiles, emails, photographs stored in the cloud, messages and online accounts. What should happen to this digital legacy has become a pressing practical and ethical question.

Many platforms allow profiles of deceased users to be memorialised, preserving them as spaces where friends and family can share memories. For some bereaved people, these spaces offer comfort and continuity. For others, encountering a loved one's profile, or receiving automated reminders of their birthday, can be painful.

Legal frameworks have struggled to keep pace. Questions arise about who owns digital assets, whether relatives have a right to access private messages and how the deceased's wishes should be determined. Many people have never considered what they would like to happen to their accounts.

Technological developments raise more profound questions. Some companies offer services that use a person's messages, recordings and posts to create artificial intelligence systems capable of simulating conversation with the deceased. Proponents suggest such "griefbots" might help people process loss or preserve family history. Critics worry that they could interfere with healthy mourning, create dependency or misrepresent the dead, generating words the person never said.

There are also questions of consent. Can a person meaningfully consent to being simulated after death, and should relatives have the power to create such simulations without explicit permission?

These developments challenge long-standing cultural practices surrounding death and memory. Different societies have always had distinct rituals for honouring the dead. Digital technologies are now creating new practices, and societies will need to decide which forms of remembrance respect both the dead and the living.
? c | What do people now leave behind when they die, besides possessions? | *Vast digital traces | Only memories | Nothing else | Only paper records | The first paragraph explains. | they now leave behind not only possessions and memories but vast digital traces
? c | How can memorialised profiles affect bereaved people? | *They can comfort some but pain others | They always comfort everyone | They are always painful | They have no emotional impact | The second paragraph explains. | For some bereaved people, these spaces offer comfort and continuity.
? c | What are AI systems simulating conversation with the deceased called in the text? | *Griefbots | Cloud memorials | Digital legacies | Automated reminders | The fourth paragraph refers to AI systems trained on a deceased person's data to simulate conversation as "griefbots". | such "griefbots"
? c | What psychological concern do critics raise about griefbots? | *They could interfere with healthy mourning. | They erase a deceased person's social media history. | They fail to preserve any authentic family recordings. | They force relatives to pay for automated birthday alerts. | The fourth paragraph reports critics' worry that griefbots could interfere with healthy mourning, create dependency or misrepresent the deceased. | they could interfere with healthy mourning
? c | What will societies need to decide, according to the writer? | *Which forms of remembrance respect both the dead and the living | Whether to ban the internet | How to stop death | How to abolish mourning rituals | The last paragraph concludes. | societies will need to decide which forms of remembrance respect both the dead and the living.

## Maps are never neutral | TR
We tend to treat maps as objective representations of reality. Yet every map involves choices: what to include and omit, which projection to use, what to name and how. These choices reflect purposes, assumptions and, often, power.

Consider projection. Representing a spherical Earth on a flat surface inevitably distorts something: area, shape, distance or direction. The widely used Mercator projection, developed for navigation, preserves angles but greatly enlarges regions near the poles. Greenland appears comparable in size to Africa, though Africa is roughly fourteen times larger. Critics have argued that such distortions shaped perceptions of the relative importance of regions, though defenders note the projection's genuine utility for navigation.

Names on maps are equally significant. Colonial powers frequently renamed places, replacing indigenous names with European ones, and the restoration of original names has become an important element of decolonisation in many countries. Disputed territories may appear differently on maps depending on where they are published, and online mapping services sometimes display different borders to users in different countries.

What maps omit can be as revealing as what they include. Historical maps of colonial territories sometimes depicted inhabited lands as empty, implicitly justifying settlement. Informal settlements in many modern cities have been left off official maps, rendering their residents invisible to planners and service providers.

In recent years, participatory mapping projects have enabled communities to map their own territories, resources and needs, sometimes supporting land rights claims or improving the delivery of services.

Recognising that maps are constructed does not mean they are arbitrary or useless. Rather, it encourages critical reading: asking who made a map, for what purpose and whose perspective it represents.
? c | What does the writer say every map involves? | *Choices reflecting purposes and power | Perfect accuracy | No assumptions | Purely arbitrary decisions | The first paragraph explains. | every map involves choices
? c | What does the Mercator projection preserve? | *Angles | Area | Distance | Scale | The second paragraph explains. | preserves angles but greatly enlarges regions near the poles.
? c | Roughly how many times larger is Africa than Greenland? | *Fourteen times | Four times | Forty times | Twenty-four times | The second paragraph notes that although the Mercator projection exaggerates Greenland's size, Africa is roughly fourteen times larger. | Africa is roughly fourteen times larger.
? c | How do online mapping services handle disputed national borders? | *They sometimes display different borders to users in different countries. | They always show identical borders to every user worldwide. | They omit disputed territories entirely from all digital maps. | They restore only pre-colonial indigenous names along borders. | The third paragraph explains that online mapping platforms sometimes display different borders depending on the user's country. | online mapping services sometimes display different borders to users in different countries.
? c | What does recognising maps as constructed encourage? | *Critical reading of who made them and why | Rejecting all maps | Ignoring borders | Dismissing maps as arbitrary | The last paragraph concludes. | it encourages critical reading

## Homesick at home | EN
The word nostalgia once referred to a painful longing for home experienced by those who had left it. In 2005, the Australian philosopher Glenn Albrecht coined a related term, solastalgia, to describe a different kind of distress: the feeling of homesickness one experiences while still at home, as the environment one knows and loves is transformed.

Albrecht first observed the phenomenon among communities affected by open-cut mining, whose familiar landscapes were being destroyed around them. Residents described a profound sense of loss and disorientation, even though they had not moved. Their home had, in a sense, left them.

Since then, the concept has been applied more widely, particularly in relation to climate change. People living in places affected by drought, wildfires, floods, coastal erosion or melting ice report similar feelings. For communities whose identity, livelihoods and cultural practices are closely tied to particular landscapes, such as farmers, fishing communities and indigenous peoples, environmental change can threaten not only material security but a sense of self and belonging.

Researchers in psychology and public health have begun to study these experiences, alongside related phenomena such as eco-anxiety, a chronic worry about environmental catastrophe. They caution against pathologising such feelings, which may be rational responses to real losses. At the same time, they recognise that distress can affect wellbeing and that communities may need support.

The concept of solastalgia draws attention to dimensions of environmental change that economic assessments often overlook. Damage is usually measured in terms of property, productivity or biodiversity; the loss of a familiar place, and the meanings attached to it, is harder to quantify. Recognising such losses may be essential for understanding how environmental change is experienced and for designing responses that address not only physical but emotional and cultural needs.
? c | Who coined the term solastalgia? | *Glenn Albrecht | Arthur Bennett | Martin Ellis | David Sinclair | The first paragraph credits the Australian philosopher Glenn Albrecht with coining the term "solastalgia" in 2005. | the Australian philosopher Glenn Albrecht coined a related term, solastalgia
? c | What does solastalgia describe? | *Homesickness experienced while still at home as the environment changes | Longing for a distant home | Fear of travel | Indifference to environmental change | The first paragraph explains. | the feeling of homesickness one experiences while still at home
? c | Where did Albrecht first observe the phenomenon? | *Among communities affected by open-cut mining | Among city dwellers | Among tourists | Among overseas migrants | The second paragraph explains. | among communities affected by open-cut mining
? c | How do researchers in psychology and public health advise treating feelings like solastalgia and eco-anxiety? | *They caution against pathologising them, seeing them as potentially rational responses. | They urge doctors to classify them immediately as clinical illnesses. | They dismiss them as exaggerated worries unrelated to real losses. | They argue that emotional distress requires no community support. | The fourth paragraph explains that researchers caution against pathologising these feelings because they may be rational responses to real losses. | They caution against pathologising such feelings
? c | What does the concept draw attention to? | *Losses that economic assessments often overlook | Rising property prices | Faster economic growth | Only measurable property damage | The last paragraph explains. | draws attention to dimensions of environmental change that economic assessments often overlook.

## The last acceptable prejudice? | PF
Discrimination based on race or gender is widely condemned, at least in principle, in many societies. Discrimination based on age, by contrast, often passes unnoticed or is treated as harmless humour. Yet ageism, defined as stereotyping, prejudice or discrimination on the basis of age, affects people at both ends of the life course and has measurable consequences.

Older people frequently encounter assumptions that they are less competent, less adaptable or less valuable than younger people. In the workplace, older applicants may be overlooked despite their experience, and older employees may be denied training or encouraged to retire. In healthcare, symptoms may be dismissed as normal ageing, and older patients may receive less aggressive treatment.

Younger people experience ageism too, being dismissed as inexperienced, entitled or irresponsible, and excluded from decision-making that affects their futures.

Ageism can also be internalised. Research suggests that people who hold negative views of ageing may experience poorer health outcomes as they grow older, possibly because such beliefs affect behaviour, stress and willingness to seek care. In some longitudinal studies, people with more positive attitudes towards ageing lived several years longer than those with negative attitudes, though the mechanisms remain debated.

Ageism is reinforced by cultural representations. Advertising frequently presents ageing as a problem to be fought, and older people are underrepresented or stereotyped in media.

Combating ageism involves legal protections against discrimination, but also changes in attitudes and institutions. Intergenerational programmes that bring young and old together have been shown to reduce prejudice. As populations age, challenging ageism becomes not only a matter of fairness but of making use of the contributions that people of all ages can make.
? c | How is age discrimination often treated, compared with race or gender discrimination? | *It often passes unnoticed or is treated as harmless humour | It is condemned more strongly | It is illegal everywhere | It provokes equal public outrage | The first paragraph explains. | Discrimination based on age, by contrast, often passes unnoticed or is treated as harmless humour.
? c | What may happen to older patients in healthcare? | *Symptoms may be dismissed as normal ageing | They always receive better care | They are treated first | They receive overly aggressive treatment | The second paragraph explains. | symptoms may be dismissed as normal ageing
? c | Who is affected by ageism according to the passage? | *Both older and younger people across the life course | Only older workers and elderly hospital patients | Only young applicants entering the workplace | Only individuals who hold positive views of ageing | The passage makes clear that ageism affects people at both ends of the life course, with younger people experiencing it as well as older people. | Younger people experience ageism too
? c | What have intergenerational programmes been shown to reduce? | *Prejudice | Fairness | Competence | Adaptability | The final paragraph states that intergenerational programmes bringing young and old people together have been shown to reduce prejudice. | Intergenerational programmes that bring young and old together have been shown to reduce prejudice.
? c | What did some longitudinal studies find? | *People with more positive attitudes to ageing lived longer | Attitudes have no effect | Negative attitudes improve health | Positive attitudes shortened lifespans | The fourth paragraph explains. | people with more positive attitudes towards ageing lived several years longer

## The myth of the lone genius | ED
Popular history tends to celebrate individual geniuses: the scientist who single-handedly transformed our understanding of the universe, the inventor working alone in a laboratory, the artist struck by sudden inspiration. These narratives are compelling, but historians increasingly argue that they misrepresent how innovation occurs.

Major discoveries usually emerge from networks of people and ideas. Scientists build on predecessors' work, exchange ideas with contemporaries and rely on assistants, technicians and institutions whose contributions are often forgotten. Many important inventions were developed simultaneously by different people working independently, suggesting that ideas become possible when the necessary knowledge and tools are available, rather than depending on a single extraordinary mind.

The myth also obscures whose contributions are recognised. Historically, women, people from colonised countries and those without formal positions often contributed to discoveries without receiving credit. Collaborators' work has sometimes been attributed to more prominent figures, a pattern some historians call the Matthew effect, after the biblical observation that those who have shall be given more.

The persistence of the lone genius narrative has consequences. It may discourage people who do not see themselves as exceptional from pursuing science or creative work. It can also shape institutions, encouraging prizes and funding structures that reward individuals rather than teams.

None of this denies that individuals can be extraordinarily talented or that personal insight matters. Rather, it suggests that creativity flourishes in environments that encourage collaboration, communication and the sharing of ideas.

Recognising the collective nature of innovation may lead to fairer recognition of contributors and to policies that foster the conditions in which new ideas can emerge, rather than waiting for geniuses to appear.
? c | What do historians increasingly argue about lone genius narratives? | *They misrepresent how innovation occurs | They are completely accurate | They are rarely told | They fairly credit forgotten assistants | The first paragraph explains. | they misrepresent how innovation occurs.
? c | What do simultaneous inventions suggest? | *Ideas become possible when knowledge and tools are available | Inventors copy each other | Geniuses are common | Breakthroughs require a single isolated mind | The second paragraph explains. | ideas become possible when the necessary knowledge and tools are available
? c | What do some historians call the pattern of credit going to prominent figures? | *The Matthew effect | The genius myth | Simultaneous invention | Collective innovation | The third paragraph names the pattern in which collaborators' work is credited to more prominent figures the Matthew effect. | a pattern some historians call the Matthew effect
? c | What is the writer's position on individual talent in relation to the lone genius myth? | *The writer accepts that individuals can be extraordinarily talented. | The writer denies that exceptional individual talent genuinely exists. | The writer argues that personal insight plays no part in discovery. | The writer claims teams succeed only without talented individuals. | The fifth paragraph explicitly clarifies that critiquing the lone genius narrative does not deny that individuals can be extraordinarily talented. | None of this denies that individuals can be extraordinarily talented
? c | According to the writer, where does creativity flourish? | *In environments encouraging collaboration and sharing ideas | In isolation | Only in universities | Under strict institutional secrecy | The fifth paragraph explains. | creativity flourishes in environments that encourage collaboration, communication and the sharing of ideas.

## The art of walking in the city | PT
In nineteenth-century Paris, writers described a figure called the flâneur: a leisurely stroller who wandered the city's streets and arcades, observing crowds, shop windows and urban life with detached curiosity. For poets and critics, the flâneur embodied a particular way of experiencing modernity, in which the city itself became a text to be read.

The idea has enjoyed a revival among writers, urbanists and artists who see aimless walking as a form of attention increasingly rare in contemporary life. Unlike commuting, which treats the city as an obstacle between destinations, strolling allows one to notice architectural details, overheard conversations and the changing character of neighbourhoods.

Critics have pointed out, however, that the classic flâneur was typically a privileged man. Women walking alone in nineteenth-century cities were often viewed with suspicion, and many people lacked the leisure or safety to wander freely. Feminist writers have explored the figure of the flâneuse, examining how gender, class and race shape who can move freely through public space and how they are perceived when they do.

Contemporary cities pose their own challenges. Car-dominated planning, privatised spaces such as shopping centres and surveillance have altered the experience of walking. In some cities, pavements are narrow or absent, making walking unpleasant or dangerous.

Urban planners have increasingly recognised the value of walkability, designing streets with wide pavements, trees, benches and mixed uses that invite people to linger. Walkable neighbourhoods are associated with better health, stronger local economies and greater social interaction.

The flâneur thus remains a useful figure for thinking about cities: not only as a model of attentive observation, but as a reminder that the freedom to wander is shaped by design, inequality and power.
? c | What was the leisurely stroller of nineteenth-century Paris called? | *The flâneur | The commuter | The urbanist | The city planner | The first paragraph identifies the leisurely nineteenth-century Parisian stroller as "the flâneur". | a figure called the flâneur
? c | How does strolling differ from commuting? | *It allows one to notice details rather than treating the city as an obstacle | It is faster | It avoids people | It focuses strictly on reaching destinations | The second paragraph explains. | Unlike commuting, which treats the city as an obstacle between destinations
? c | Who, according to critics, was the classic flâneur typically? | *A privileged man | A working-class woman | A female feminist writer | A daily factory commuter | The third paragraph notes critics' observation that the classic flâneur was typically a privileged man, as women lacked equal freedom to wander alone. | the classic flâneur was typically a privileged man.
? c | What have feminist writers explored? | *How gender, class and race shape who can move freely | The history of cars | Shopping habits | How car-dominated planning improves safety | The third paragraph explains. | examining how gender, class and race shape who can move freely through public space
? c | What is the flâneur a reminder of, according to the writer? | *That the freedom to wander is shaped by design, inequality and power | That walking is outdated | That cities should ban cars | That all citizens wander on equal terms | The last paragraph concludes. | the freedom to wander is shaped by design, inequality and power.

## Inheritance and fairness | MS
Inheritance is one of the most emotionally charged issues in economic policy. Many people regard passing wealth to their children as a natural expression of love and a reward for a lifetime of work. Others see large inheritances as fundamentally incompatible with equality of opportunity, allowing advantages to accumulate across generations regardless of merit.

The scale of inherited wealth is substantial. In many wealthy countries, a growing share of total wealth is inherited rather than earned, and economists have documented how inheritances contribute to wealth inequality. Children of wealthy parents may receive not only bequests on their parents' death but substantial transfers during their lifetimes, helping with education, housing deposits and business ventures.

Taxes on inheritance and estates are among the most unpopular taxes, even among people unlikely ever to pay them. Opponents argue that such taxes amount to double taxation, since the wealth has often already been taxed as income, and that they penalise thrift and family businesses. Some countries have abolished inheritance taxes altogether.

Supporters contend that inheritance taxes are among the fairest forms of taxation, since heirs did nothing to earn the wealth they receive. They argue that revenues could fund public services or reduce taxes on work, and that limiting inherited advantage is consistent with meritocratic principles.

Design matters considerably. Many inheritance tax systems contain exemptions and loopholes, allowing the wealthiest families to transfer assets through trusts or gifts while those with moderate estates pay. Proposals include taxing recipients rather than estates, setting lifetime limits on tax-free receipts and closing avoidance mechanisms.

The debate reflects competing values: family autonomy and the desire to provide for one's children on one side, and equality of opportunity on the other. How societies balance them shapes the distribution of wealth across generations.
? c | How do many people regard passing wealth to their children? | *As a natural expression of love | As unfair | As illegal | As a threat to family autonomy | The first paragraph explains. | as a natural expression of love and a reward for a lifetime of work.
? c | What have economists documented? | *How inheritances contribute to wealth inequality | That inheritances reduce inequality | That inheritance is rare | That lifetime transfers rarely help heirs | The second paragraph explains. | economists have documented how inheritances contribute to wealth inequality.
? c | How do the public generally regard taxes on inheritance and estates? | *They are among the most unpopular taxes, even among non-payers. | They are broadly popular, especially among people unlikely to pay them. | They are rarely opposed except by families holding vast trusts. | They are warmly welcomed as incentives for household thrift. | The third paragraph states that taxes on inheritance and estates are among the most unpopular taxes, even among people unlikely ever to pay them. | Taxes on inheritance and estates are among the most unpopular taxes
? c | What do opponents call inheritance taxes, since wealth was already taxed? | *Double taxation | Lifetime exemption | Wealth avoidance | Public subsidy | The third paragraph states that opponents describe inheritance taxes as "double taxation" because the wealth has often already been taxed as income. | such taxes amount to double taxation
? c | What does the debate reflect, according to the writer? | *Competing values of family autonomy and equality of opportunity | Only technical tax questions | Disagreement about statistics | Widespread public support for estate taxes | The last paragraph concludes. | The debate reflects competing values

## Algorithms in the courtroom | TE
In several countries, courts and parole boards have used algorithmic tools to assess the likelihood that a defendant will reoffend. These risk assessment systems analyse data such as criminal history, age and other factors to produce scores intended to inform decisions about bail, sentencing or release.

Proponents argue that algorithms can reduce inconsistency and bias in human judgement. Judges, like all people, are influenced by fatigue, mood and unconscious prejudice; studies have found that decisions can vary depending on factors as arbitrary as the time of day. A well-designed tool, supporters suggest, could apply consistent criteria and help identify defendants who can safely be released.

Critics have raised serious concerns. Investigations of some tools found that they produced higher rates of false positives for certain groups, labelling people as high risk who did not go on to reoffend. Because algorithms are trained on historical data, they may reproduce patterns of past discrimination; if certain communities were more heavily policed, their members will appear more often in criminal records, regardless of underlying behaviour.

Transparency is another problem. Some tools are developed by private companies that treat their methods as trade secrets, making it difficult for defendants to challenge scores that affect their liberty. There are also questions about whether judges understand the limitations of the scores and whether they defer to them excessively.

Researchers have shown that different mathematical definitions of fairness can be mutually incompatible, meaning that no algorithm can satisfy all of them simultaneously. Choosing among them is not a technical matter but a value judgement.

The debate illustrates a broader point: algorithms do not eliminate human choices but embed them, often less visibly. Their use in decisions affecting liberty demands particular scrutiny, transparency and accountability.
? c | What do risk assessment systems aim to estimate? | *The likelihood that a defendant will reoffend | The cost of a trial | The age of defendants | The reliability of witness testimony | The first paragraph explains. | to assess the likelihood that a defendant will reoffend.
? c | Why do proponents favour algorithms? | *They can reduce inconsistency and bias in human judgement | They are cheaper than lawyers | They replace courts | They satisfy all mathematical fairness tests | The second paragraph explains. | algorithms can reduce inconsistency and bias in human judgement.
? c | What risk arises when courtroom algorithms are trained on historical crime data? | *They may reproduce patterns of past discrimination. | They are immune to any biases present in historical records. | They automatically eliminate false positives for every community. | They prevent police from recording minor offences unequally. | The third paragraph warns that algorithms trained on historical data may reproduce patterns of past discrimination, such as disproportionate policing. | they may reproduce patterns of past discrimination
? c | Why is it difficult to challenge some scores? | *Because private companies treat their methods as trade secrets | Because courts forbid defendants from viewing their bail hearings | Because algorithms ignore criminal history and defendant age entirely | Because judges always prefer human fatigue over numerical scores | The fourth paragraph explains that defendants find some risk scores hard to challenge because private developers treat their methods as trade secrets. | treat their methods as trade secrets
? c | What does the writer say algorithms do with human choices? | *Embed them, often less visibly | Eliminate them | Ignore them | Make them easier to challenge | The last paragraph concludes. | algorithms do not eliminate human choices but embed them, often less visibly.

## Eating with a conscience | FD
Food choices have become moral choices for many people. Consumers increasingly consider not only taste, price and health but the environmental impact of their diets, the welfare of animals and the working conditions of those who produce food. Labels proclaiming food to be organic, fair trade, free-range or locally sourced respond to these concerns.

Yet ethical eating is more complicated than labels suggest. Considerations can conflict. Locally produced food may involve fewer transport emissions, but in some cases food grown in heated greenhouses nearby has a larger carbon footprint than produce shipped from warmer climates. Organic farming avoids synthetic pesticides but may require more land to produce the same yield. Plant-based diets generally have lower environmental impacts, but some plant foods require large amounts of water or involve labour exploitation.

Information is a further challenge. Supply chains are long and complex, and consumers rarely know how their food was produced. Certification schemes provide some assurance, but standards vary and some labels have been criticised as more marketing than substance.

There are also questions of access and responsibility. Ethically produced food is often more expensive, raising concerns that ethical eating becomes a privilege of the affluent. Some critics argue that focusing on individual consumer choices diverts attention from the structural changes, such as regulation of agriculture and fair wages for workers, that would have greater impact.

Nevertheless, consumer choices can influence markets, and growing demand has encouraged producers to improve practices.

Perhaps the most realistic approach recognises that perfect ethical consistency is impossible, while still making informed choices where possible and supporting policies that make sustainable and fair food accessible to everyone, not only those who can afford to pay more.
? c | What do consumers increasingly consider when choosing food? | *Environmental impact, animal welfare and working conditions | Only price | Only taste | Strictly personal health | The first paragraph explains. | the environmental impact of their diets, the welfare of animals and the working conditions of those who produce food.
? c | Why might local food sometimes have a larger carbon footprint? | *It may be grown in heated greenhouses | It travels further | It uses more packaging | It relies on excessive refrigeration | The second paragraph explains. | food grown in heated greenhouses nearby has a larger carbon footprint than produce shipped from warmer climates.
? c | What potential trade-off does organic farming involve, according to the second paragraph? | *It avoids synthetic pesticides but may require more land for the same yield. | It produces larger yields per hectare while using heated greenhouses. | It guarantees lower water use than all plant-based alternatives. | It eliminates transport emissions by banning imported produce. | The second paragraph notes that although organic farming avoids synthetic pesticides, it may require more land to achieve the same yield. | may require more land to produce the same yield.
? c | What concern does the higher price of ethical food raise? | *That ethical eating becomes a privilege of the affluent | That local greenhouses produce far fewer carbon emissions | That certification labels always guarantee fair farm wages | That consumers stop caring about environmental sustainability | The fourth paragraph explains the concern that higher prices turn ethical eating into a privilege of the affluent. | ethical eating becomes a privilege of the affluent.
? c | What does the writer suggest is the most realistic approach? | *Making informed choices while supporting policies for fair access | Achieving perfect consistency | Ignoring ethics | Accepting every food label uncritically | The last paragraph concludes. | while still making informed choices where possible and supporting policies

## Living by the clock | DL
For most of human history, time was measured by natural rhythms: sunrise and sunset, the seasons, the tides. Work was organised around tasks rather than hours; a farmer worked until the harvest was gathered, not until a fixed time. The mechanical clock, and later industrialisation, transformed this relationship.

Factories required workers to arrive and leave at set times, synchronising labour with machines. Historians have described how industrial societies instilled "time discipline", teaching workers to regard time as a resource to be spent, saved or wasted. The phrase "time is money" captures this shift.

The standardisation of time accelerated with railways. Before the nineteenth century, towns kept local time based on the position of the sun, so that clocks in neighbouring cities might differ by several minutes. Railway timetables required uniformity, leading eventually to time zones and a globally coordinated system.

Today, digital technologies have intensified the regulation of time. Smartphones synchronise automatically, calendars schedule our days in fifteen-minute blocks and productivity apps track how we spend each hour. Paradoxically, while technology promises to save time, many people report feeling more pressed for time than ever.

Some scholars distinguish between clock time, measured and uniform, and lived time, the subjective experience of duration, in which an hour of waiting can feel endless while an absorbing conversation seems to pass in minutes. Modern life tends to privilege the former, sometimes at the expense of the latter.

Movements advocating "slowness", in food, travel and work, can be understood as attempts to reclaim lived time. They do not reject clocks, but question whether efficiency should be the dominant value governing how we spend our lives.
? c | How was work organised before industrialisation, according to the text? | *Around tasks rather than hours | By fixed working hours | By digital calendars | By global time zones | The first paragraph explains. | Work was organised around tasks rather than hours
? c | What did industrial societies instil, according to historians? | *Time discipline | Lived time | Natural rhythms | Slowness movements | The second paragraph states that historians describe industrial societies as having instilled "time discipline", treating time as a resource. | societies instilled "time discipline"
? c | What led to standardised time and time zones? | *Railway timetables | Factories | Smartphones | Productivity apps | The third paragraph explains. | Railway timetables required uniformity, leading eventually to time zones
? c | Despite digital time-saving tools, how do many people today report feeling about time? | *More pressed for time than ever | Less pressed for time than before | Indifferent to scheduling their daily hours | Wholly governed by seasonal natural rhythms | The fourth paragraph highlights the paradox that despite technology promising to save time, many people feel more pressed for time than ever. | many people report feeling more pressed for time than ever.
? c | How can slowness movements be understood? | *As attempts to reclaim lived time | As a rejection of all clocks | As a form of laziness | As efforts to maximise efficiency | The last paragraph concludes. | can be understood as attempts to reclaim lived time.

## Moving with the climate | EN
Human migration has always been influenced by environmental conditions. Droughts, floods and changing seasons have driven people to seek new homes throughout history. Climate change is expected to make such pressures more frequent and severe, raising difficult questions about how societies should respond.

Estimating the scale of future climate-related migration is notoriously difficult. Environmental factors rarely act alone; they interact with economic, political and social conditions. A drought may push a farmer to migrate, but whether they do so depends on income, opportunities elsewhere, social networks and government policies. Most climate-related movement is likely to occur within countries rather than across borders, often from rural areas to cities.

The legal status of people displaced by environmental change is unclear. International refugee law protects those fleeing persecution, but not those leaving because of environmental degradation. Some legal scholars have called for new frameworks; others argue that existing human rights obligations already provide some protection. A few courts have considered whether returning people to places made uninhabitable by climate change could violate their rights.

Migration is not only a problem but can be a form of adaptation. Moving to areas with better prospects can reduce vulnerability, and remittances sent home may help families cope with environmental stress. Some governments have even planned managed relocation of communities from low-lying coastal areas.

At the same time, the poorest and most vulnerable may lack the resources to move at all, leaving them "trapped" in increasingly hazardous places.

How societies respond, through investment in adaptation, legal protections and fair responsibility-sharing between countries that contributed most to climate change and those most affected, will shape whether climate-related migration becomes a humanitarian crisis or a managed transition.
? c | Why is estimating future climate migration difficult? | *Environmental factors interact with economic, political and social conditions | There is no climate change | Migration never happens | Climate effects operate entirely in isolation | The second paragraph explains. | Environmental factors rarely act alone; they interact with economic, political and social conditions.
? c | Where is most climate-related movement likely to occur? | *Within countries | Across oceans | Only to Europe | Mostly across international borders | The second paragraph explains. | Most climate-related movement is likely to occur within countries rather than across borders
? c | What protection does existing international refugee law provide for people displaced by environmental degradation? | *It does not protect those fleeing environmental degradation. | It clearly protects them on the same basis as persecution. | It guarantees them permanent relocation across international borders. | It requires courts to award them financial adaptation grants. | The third paragraph states that international refugee law covers those fleeing persecution, not people leaving because of environmental degradation. | but not those leaving because of environmental degradation.
? c | What might the poorest lack, leaving them trapped? | *The resources to move | Awareness of rising coastal hazards | Permission from international refugee courts | Willingness to adapt to changing climates | The fifth paragraph explains that the poorest and most vulnerable people may lack the resources to move at all, leaving them trapped in hazardous areas. | may lack the resources to move at all
? c | How can migration be seen, according to the text? | *As a form of adaptation | Only as a problem | As illegal | As a purely recent phenomenon | The fourth paragraph explains. | Migration is not only a problem but can be a form of adaptation.

## The privacy paradox | TE
Surveys consistently show that people care about their privacy. Large majorities express concern about how companies and governments collect and use personal data. Yet the same people readily share information online, accept cookies without reading them and use services whose business models depend on data collection. Researchers call this apparent contradiction the privacy paradox.

Several explanations have been proposed. One suggests that people's stated concerns are simply not strong enough to change behaviour when weighed against the convenience and benefits of digital services. Another emphasises the difficulty of making informed choices. Privacy policies are long and complex, and the consequences of sharing data are often invisible, delayed and uncertain, making them hard to evaluate.

A third explanation challenges the idea that the behaviour is contradictory at all. In many cases, people have little meaningful choice. Opting out of major platforms may mean exclusion from social and professional life, and alternatives that protect privacy may be unavailable or impractical. What looks like indifference may be resignation, a sense that privacy has already been lost and individual action makes little difference.

Psychological factors also play a role. People tend to value immediate rewards over distant risks, and design choices, such as default settings that maximise sharing, nudge users towards disclosure.

These findings have implications for policy. If individuals cannot realistically protect their privacy through informed consent alone, then placing responsibility on them may be ineffective. Some regulators have therefore moved towards requiring privacy by default, limiting data collection and restricting certain uses regardless of consent.

The privacy paradox may thus reveal less about individual inconsistency than about the structure of a digital economy in which meaningful choice is often constrained.
? c | What is the privacy paradox? | *People say they care about privacy yet readily share data | People refuse to use the internet | Companies protect all data | People feel unconcerned about data collection | The first paragraph explains. | Researchers call this apparent contradiction the privacy paradox.
? c | Why is it hard to make informed choices about data? | *Policies are complex and consequences are invisible and delayed | Policies are too short | Data has no value | Harms always appear immediately and clearly | The second paragraph explains. | the consequences of sharing data are often invisible, delayed and uncertain
? c | According to the third explanation, what may apparent indifference actually be? | *Resignation | Convenience | Exclusion | Consent | The third paragraph proposes that apparent indifference towards privacy may be resignation—a belief that privacy is already lost. | What looks like indifference may be resignation
? c | How do digital design choices such as default settings frequently influence user behaviour? | *They nudge users towards greater disclosure and sharing. | They automatically limit data collection regardless of consent. | They encourage users to read lengthy privacy policies carefully. | They prompt platforms to delete personal data by default. | The fourth paragraph notes that design choices, such as default settings maximising sharing, nudge users towards disclosing personal data. | default settings that maximise sharing, nudge users towards disclosure.
? c | What does the writer suggest the paradox reveals? | *The structure of a digital economy that constrains choice | Pure individual inconsistency | That privacy no longer matters | That informed consent alone protects users | The last paragraph concludes. | than about the structure of a digital economy in which meaningful choice is often constrained.

## Children and risk | PF
In many wealthy countries, children today enjoy far less independent freedom than previous generations did. Studies comparing generations have found that the distance children are allowed to roam from home without supervision has shrunk dramatically. Many children are driven to school, supervised in structured activities and rarely play outdoors without adults present.

These changes reflect understandable parental concerns about traffic, strangers and accidents. Yet some researchers argue that the perception of danger has grown faster than actual risk. In many places, crimes against children by strangers are rare, and media coverage of rare tragedies may distort parents' sense of probability.

Critics of overprotection suggest that it may carry its own costs. Unsupervised play allows children to take risks, solve problems, negotiate with peers and develop confidence and resilience. Some psychologists argue that a lack of such experiences may contribute to anxiety, as children who are shielded from manageable risks may struggle to cope with uncertainty later.

Advocates of "risky play" distinguish between hazards, which children cannot perceive or manage, and risks that children can assess and learn from, such as climbing trees or using tools under appropriate conditions. Some playgrounds have deliberately introduced elements such as loose materials and natural features that invite exploration.

Social factors also matter. Parents who allow children freedom may face judgement from others, or even, in some places, legal consequences. Neighbourhood design, with busy roads and few safe spaces, may make independent play genuinely difficult.

The debate does not suggest abandoning safety concerns, but rather finding a balance. As one researcher put it, the goal is to make childhood "as safe as necessary, not as safe as possible".
? c | What has happened to children's independent roaming? | *The distance has shrunk dramatically | It has increased | It has not changed | It has flourished in wealthy nations | The first paragraph explains. | the distance children are allowed to roam from home without supervision has shrunk dramatically.
? c | What do some researchers argue about perceptions of danger? | *They have grown faster than actual risk | They match actual risk | They are too low | They remain unaffected by news coverage | The second paragraph explains. | the perception of danger has grown faster than actual risk.
? c | How do advocates of "risky play" distinguish between hazards and risks? | *Hazards cannot be perceived or managed by children, whereas risks can be assessed and learned from. | Hazards and risks are treated as identical dangers that children must always avoid. | Risks are unforeseeable dangers, whereas hazards help children build resilience. | Hazards are safe playground features, whereas risks require constant adult supervision. | The fourth paragraph states that risky-play advocates separate hazards—which children cannot perceive or manage—from risks they can assess and learn from. | distinguish between hazards, which children cannot perceive or manage, and risks
? c | What may parents who allow children freedom face from others? | *Judgement | Admiration | Assistance | Reassurance | The fifth paragraph notes that parents who grant children independent freedom may face judgement from others or even legal consequences. | may face judgement from others
? c | What is the goal, according to the researcher quoted? | *As safe as necessary, not as safe as possible | As safe as possible | No safety rules | Eliminating every manageable risk | The last paragraph quotes it. | as safe as necessary, not as safe as possible

## Rituals without religion | DL
Rituals have long been associated with religion: weddings, funerals, festivals and rites of passage were traditionally organised by religious institutions. As many societies have become more secular, some observers predicted that ritual itself would decline. Instead, rituals have persisted and evolved in new forms.

Anthropologists define ritual broadly as formalised, repeated actions that carry symbolic meaning. By this definition, secular life is full of rituals: graduation ceremonies, birthday celebrations, national holidays, sports events and even morning routines. Many people who do not identify with any religion still mark significant life transitions with ceremonies, often designing them to reflect personal values.

Research suggests that rituals serve important psychological and social functions. They can reduce anxiety in uncertain situations, providing a sense of control and structure. Performing rituals before stressful events, such as performances or exams, has been found in some studies to improve performance. Shared rituals strengthen group cohesion, creating a sense of belonging and continuity across generations.

Rituals also help people cope with grief. Funerals, memorials and anniversaries provide structured ways to acknowledge loss and support the bereaved. In secular contexts, people have developed new forms of commemoration, from personalised ceremonies to online memorials.

Critics sometimes dismiss rituals as empty formalities. Yet their power often lies precisely in their form. Repetition, symbolism and collective participation can convey meanings that words alone struggle to express.

The persistence of ritual in secular societies suggests that the human need for meaning, connection and marking time does not depend on any particular belief system. As traditional institutions lose influence, people continue to create rituals, adapting old forms and inventing new ones to give shape to their lives.
? c | What did some observers predict about ritual in secular societies? | *It would decline | It would grow stronger | It would become religious | It would stay completely unchanged | The first paragraph explains. | some observers predicted that ritual itself would decline.
? c | How do anthropologists define ritual broadly? | *Formalised, repeated actions that carry symbolic meaning | Spontaneous gestures devoid of any cultural structure | Solemn ceremonies restricted exclusively to religious institutions | Private habits performed purely for practical efficiency | The second paragraph defines ritual broadly in anthropology as formalised, repeated actions carrying symbolic meaning. | formalised, repeated actions that carry symbolic meaning.
? c | What psychological function can rituals serve? | *Reducing anxiety and providing a sense of control | Increasing stress | Replacing sleep | Undermining group cohesion | The third paragraph explains. | They can reduce anxiety in uncertain situations, providing a sense of control and structure.
? c | How does the writer respond to critics who dismiss rituals as empty formalities? | *The power of rituals often lies precisely in their form. | Critics are right that rituals are merely hollow formalities. | Meaning depends solely on spoken words rather than repetition. | Secular ceremonies fail to convey symbolism without religious doctrine. | The fifth paragraph counters critics by stating that the power of rituals often lies precisely in their form. | their power often lies precisely in their form.
? c | What does the persistence of secular ritual suggest? | *The need for meaning and connection does not depend on a particular belief system | Religion is returning | Rituals are harmful | People cannot invent meaningful new ceremonies | The last paragraph concludes. | does not depend on any particular belief system.

## Misunderstandings between nations | CO
Diplomacy depends on communication, yet communication between governments is fraught with potential for misunderstanding. Differences in language, culture and political context can lead to misinterpretations with significant consequences.

Translation presents obvious challenges. Diplomatic texts are drafted with careful attention to wording, since a single term can carry legal or political implications. Ambiguity is sometimes deliberate, allowing parties to agree on a text that each interprets differently. When agreements exist in multiple official languages, discrepancies between versions can become sources of dispute.

Cultural differences in communication style also matter. Some cultures favour direct expression, while others rely heavily on context, implication and indirectness. A statement intended as a polite refusal in one culture may be understood as a tentative acceptance in another. Silence, too, carries different meanings: it may signal disagreement, reflection or respect.

Historical memory shapes interpretation. Words or gestures that seem neutral to one party may evoke painful historical associations for another. Leaders who fail to appreciate such sensitivities may cause offence unintentionally.

Domestic politics complicate matters further. Leaders often speak simultaneously to foreign governments and domestic audiences, and statements designed to reassure voters may be read abroad as threats or provocations.

Diplomats develop skills to manage these risks: careful listening, attention to context, cultivation of personal relationships and the use of interpreters with deep cultural knowledge. Back channels, informal communications away from public scrutiny, allow clarification of intentions.

The study of diplomatic misunderstanding offers lessons beyond international relations. It reminds us that communication involves not only the transmission of words but the interpretation of meaning, shaped by expectations, history and context that speakers may not share.
? c | Why is ambiguity sometimes deliberate in diplomatic texts? | *It allows parties to agree on a text each interprets differently | It saves time | It is required by law | It guarantees a single shared meaning | The second paragraph explains. | allowing parties to agree on a text that each interprets differently.
? c | What might a polite refusal in one culture be understood as in another? | *A tentative acceptance | A strong agreement | An insult | A formal apology | The third paragraph explains. | may be understood as a tentative acceptance in another.
? c | What risk arises when political leaders make statements aimed at reassuring domestic voters? | *Foreign governments may read them as threats or provocations. | Domestic voters routinely dismiss them as meaningless diplomatic jargon. | Foreign translators invariably interpret them as tentative acceptances. | Back channels automatically eliminate any unintended international offence. | The fifth paragraph explains that remarks aimed at domestic voters may be read abroad as threats or provocations. | may be read abroad as threats or provocations.
? c | What are informal communications away from public scrutiny called? | *Back channels | Domestic speeches | Official drafts | Public provocations | The sixth paragraph names informal diplomatic communications conducted away from public scrutiny "back channels". | Back channels, informal communications away from public scrutiny
? c | What broader lesson does the study of diplomatic misunderstanding offer? | *Communication involves interpreting meaning shaped by context | Words always mean the same everywhere | Diplomacy is unnecessary | Speakers always share the same expectations | The last paragraph concludes. | communication involves not only the transmission of words but the interpretation of meaning

## Why forecasts fail | MS
Economic forecasts appear with confident precision: growth of 2.1 percent next year, inflation falling to a specific figure. Yet the record of economic forecasting is sobering. Major recessions have frequently been missed, and forecasts made even a year in advance often diverge substantially from outcomes.

Part of the problem is inherent. Economies are complex systems involving millions of interacting decisions, influenced by expectations, emotions and events that cannot be predicted, such as pandemics, wars or technological breakthroughs. Small changes can have large and unexpected effects.

The data on which forecasts rely are themselves imperfect. Initial estimates of economic growth are frequently revised, sometimes substantially, as more information becomes available. Forecasters may be working with an inaccurate picture of the present, let alone the future.

There are also behavioural factors. Forecasters may cluster around consensus views, since being wrong alongside others carries less reputational risk than being wrong alone. Models built on historical patterns may fail when circumstances change in ways the past did not anticipate.

Moreover, forecasts can influence the outcomes they predict. If a respected institution predicts a recession, businesses may cut investment and consumers may reduce spending, contributing to the downturn.

None of this means forecasts are worthless. They provide structured frameworks for thinking about the future and identifying risks. The problem lies in how they are communicated and used. Presenting single figures conveys false certainty; ranges and scenarios better reflect the genuine uncertainty involved.

Some economists advocate greater humility, encouraging decision-makers to plan for multiple possible futures rather than relying on a single prediction. Building resilience, the capacity to cope with unexpected shocks, may be more valuable than attempting to foresee them precisely.
? c | What does the record of economic forecasting show? | *Major recessions have often been missed | Forecasts are always correct | Recessions are easy to predict | One-year forecasts match actual outcomes | The first paragraph explains. | Major recessions have frequently been missed
? c | Why may forecasters cluster around consensus views? | *Being wrong alongside others carries less reputational risk | They share offices | Consensus is always right | Standing out alone carries less risk | The fourth paragraph explains. | being wrong alongside others carries less reputational risk than being wrong alone.
? c | How can economic forecasts affect the real economy after they are published? | *They can influence the very outcomes they predict. | They remain entirely detached from business and consumer behaviour. | They prevent downturns whenever respected institutions predict recession. | They force forecasters to abandon consensus views immediately. | The fifth paragraph explains that forecasts can influence the outcomes they predict, as when recession predictions curb investment and spending. | forecasts can influence the outcomes they predict.
? c | What better reflects uncertainty than single figures? | *Ranges and scenarios | Consensus predictions | Unrevised estimates | Historical patterns | The sixth paragraph states that ranges and scenarios reflect genuine uncertainty better than single-figure predictions. | ranges and scenarios better reflect the genuine uncertainty involved.
? c | What may be more valuable than precise prediction, according to some economists? | *Building resilience | Making more forecasts | Ignoring uncertainty | Relying on a single figure | The last paragraph concludes. | may be more valuable than attempting to foresee them precisely.

## The wild garden | NW
For centuries, the ideal garden in many cultures has been one of order: neatly trimmed lawns, clipped hedges, weed-free beds and carefully arranged flowers. Such gardens express control over nature and, historically, social status, since maintaining them required labour and resources.

In recent decades, a different aesthetic has gained ground. "Wild" or naturalistic gardening encourages native plants, long grass, wildflowers and areas left deliberately untidy. Advocates argue that such gardens provide habitat for insects, birds and other wildlife whose populations have declined, partly because of the loss of natural habitats.

The ecological case is substantial. Lawns that are frequently mown and treated with chemicals support little biodiversity. Allowing grass to grow, leaving fallen leaves and dead wood, and planting native species can provide food and shelter for pollinators and other creatures. Collectively, private gardens cover significant areas in many countries, so changes in gardening practice could have meaningful effects.

Yet the shift raises cultural tensions. To some neighbours, an unmown lawn signals neglect rather than ecological virtue. In some places, local regulations have required residents to maintain tidy gardens, leading to disputes. Proponents suggest that small signals of intention, such as a mown path through long grass or a sign explaining the purpose, can help others interpret wildness as deliberate.

There is also a philosophical dimension. The wild garden challenges assumptions about beauty and the relationship between humans and nature. Rather than imposing order, gardeners collaborate with natural processes, accepting a degree of unpredictability.

Few advocates propose abandoning cultivation altogether. Most gardens will continue to reflect human preferences. But the movement invites reconsideration of what a well-kept garden means, suggesting that tidiness and ecological health are not always aligned.
? c | What did traditional orderly gardens express? | *Control over nature and social status | Wildness | Poverty | Natural unpredictability | The first paragraph explains. | Such gardens express control over nature and, historically, social status
? c | Why do advocates favour wild gardens? | *They provide habitat for declining wildlife | They are easier to sell | They need more chemicals | They require intensive daily mowing | The second paragraph explains. | such gardens provide habitat for insects, birds and other wildlife whose populations have declined
? c | What does the writer say about biodiversity on lawns that are frequently mown and chemically treated? | *They support little biodiversity. | They support an abundance of native insects and pollinators. | They provide richer wildlife shelter than wildflower beds. | They require no human resources or labour to keep tidy. | The third paragraph states explicitly that frequently mown, chemically treated lawns support little biodiversity. | support little biodiversity.
? c | What small signal can help neighbours see wildness as deliberate? | *A mown path through long grass | A clipped hedge surrounding a weed-free lawn | A local regulation mandating tidy flower beds | A chemical treatment applied to fallen leaves | The fourth paragraph mentions a mown path through long grass alongside an explanatory sign as small signals showing that wildness is deliberate. | such as a mown path through long grass or a sign explaining the purpose
? c | What does the movement suggest about tidiness and ecological health? | *They are not always aligned | They are always the same | Tidiness is always better | Tidiness guarantees rich urban biodiversity | The last paragraph concludes. | suggesting that tidiness and ecological health are not always aligned.

## The weight of heritage status | TR
Inclusion on a list of world heritage sites is widely regarded as an honour. It recognises a place's outstanding cultural or natural value, can attract international funding and expertise, and often brings a surge of visitors. For many governments, securing such status is a source of national pride and an economic opportunity.

Yet heritage designation can have unintended consequences. Increased tourism may strain fragile sites, crowd historic towns and drive up living costs for residents. In some designated towns, local people have moved away as homes are converted into guesthouses and shops cater to tourists rather than residents. The place preserved may become a stage set, maintained for visitors but emptied of the community that gave it meaning.

Designation can also freeze places in time. Rules intended to protect historic character may restrict residents' ability to modernise homes, install new facilities or adapt buildings to changing needs. Communities may feel that decisions about their environment are made by distant experts rather than by those who live there.

Questions also arise about whose heritage is recognised. Critics have noted that lists have historically favoured monumental architecture and sites associated with dominant cultures, while intangible heritage, such as traditional knowledge, rituals and crafts, and the heritage of marginalised communities received less attention. Efforts have been made to broaden the criteria.

Some sites have managed designation more successfully, involving residents in planning, managing visitor numbers and ensuring that tourism revenues benefit local communities.

The challenge is to protect what makes places valuable without turning them into museums. Heritage, many argue, is not only about preserving physical structures but about sustaining the living communities and practices that give them significance.
? c | What can world heritage status bring? | *International funding, expertise and visitors | Fewer tourists | Lower prices | Easier home modernisation | The first paragraph explains. | can attract international funding and expertise, and often brings a surge of visitors.
? c | What may happen to residents of some designated towns? | *They move away as homes become guesthouses | They become wealthy | They gain more space | They face lower living costs | The second paragraph explains. | local people have moved away as homes are converted into guesthouses
? c | Which type of heritage have world heritage lists historically favoured? | *Monumental architecture and sites linked to dominant cultures | Intangible heritage such as oral rituals and traditional crafts | Contemporary homes adapted with modern residential facilities | Sites belonging primarily to marginalised local communities | The fourth paragraph notes that heritage lists historically favoured monumental architecture and dominant-culture sites over intangible heritage. | lists have historically favoured monumental architecture
? c | Name one example of intangible heritage mentioned. | *Traditional knowledge | Monumental architecture | Tourist guesthouses | Historic buildings | The fourth paragraph explicitly lists traditional knowledge alongside rituals and crafts as examples of intangible heritage. | such as traditional knowledge, rituals and crafts
? c | What is the challenge, according to the writer? | *Protecting places without turning them into museums | Attracting more visitors | Removing residents | Freezing historic towns in time | The last paragraph concludes. | The challenge is to protect what makes places valuable without turning them into museums.

## Is lying ever right? | PF
Most moral traditions condemn lying, yet most people lie regularly, often about trivial matters. We praise gifts we dislike, claim to be fine when we are not and offer excuses to avoid unwanted invitations. The question of whether lying can ever be justified has occupied philosophers for centuries.

The eighteenth-century philosopher Immanuel Kant took a famously strict position. He argued that lying is always wrong, even to a murderer asking where a potential victim is hiding. For Kant, lying treats others merely as means, undermining the trust on which human communication depends, and its wrongness cannot be outweighed by good consequences.

Most people find this conclusion counterintuitive. Consequentialist approaches judge actions by their outcomes. From this perspective, a lie that prevents serious harm may be not only permissible but obligatory. Yet consequentialism faces its own difficulty: if lies are justified whenever they produce better outcomes, trust could erode, since people could never be sure when others judged deception beneficial.

Many ethicists adopt intermediate positions. Some distinguish between lies that serve the deceiver's interests and those intended to protect others. Others emphasise context: in some relationships, such as between doctors and patients, honesty carries particular weight, while social conventions in other settings may make small untruths widely understood and harmless.

Psychological research suggests that people judge lies differently depending on intentions. "Prosocial" lies told to benefit others are often viewed more favourably than selfish ones, and in some studies are even seen as more moral than harmful truths.

The persistence of the debate reflects a genuine tension between two values: honesty, which sustains trust, and kindness or protection of others, which may sometimes seem to require departing from it.
? c | What was Kant's position on lying? | *It is always wrong, even to a murderer | It is acceptable to protect others | It depends on outcomes | It is required to prevent serious harm | The second paragraph explains. | He argued that lying is always wrong, even to a murderer
? c | How do consequentialist approaches judge actions? | *By their outcomes | By intentions only | By rules | By social conventions | The third paragraph explains. | Consequentialist approaches judge actions by their outcomes.
? c | What difficulty does consequentialism face regarding lies that yield better outcomes? | *It risks eroding trust if lies are justified by good outcomes. | It forbids telling a lie even to prevent serious harm to others. | It ignores an action's actual outcomes when judging moral duty. | It treats every prosocial untruth as worse than a harmful truth. | The third paragraph warns that justifying lies whenever they yield better outcomes could erode trust, as people could never rely on honesty. | trust could erode
? c | What are lies told to benefit others called? | *Prosocial lies | Selfish untruths | Mandatory deceptions | Trivial excuses | The fifth paragraph identifies lies told to benefit others as "prosocial" lies. | "Prosocial" lies told to benefit others
? c | What tension does the persistence of the debate reflect? | *Between honesty and kindness or protection of others | Between wealth and poverty | Between science and art | Between tradition and modern progress | The last paragraph concludes. | a genuine tension between two values

## What makes a home | HF
A house is a physical structure; a home is something more elusive. Philosophers, psychologists and architects have long tried to understand what transforms a dwelling into a place of belonging, security and identity.

Research suggests that home involves a sense of control: the ability to shape one's environment, decide who enters and personalise space. Possessions play an important role, not merely as objects but as carriers of memory and identity. Photographs, inherited furniture and objects from significant places help people construct continuity between past and present selves.

Home is also relational. For many people, home is less a place than the presence of family or community. Migrants often describe home as divided between countries or as something carried within relationships rather than tied to a particular location.

The meaning of home becomes particularly visible when it is threatened. People who lose homes through eviction, disaster or displacement often describe a loss that goes beyond material property, encompassing security, routine and identity. Researchers studying homelessness emphasise that the absence of home affects not only physical health but dignity and social belonging.

Contemporary housing markets complicate these meanings. In many cities, rising prices have turned housing into a financial asset, and young people may rent for years in precarious arrangements that prevent them from personalising space or feeling settled. Some scholars argue that treating housing primarily as an investment undermines its role as home.

Architecture can support or hinder the creation of home. Spaces that allow privacy, personal adaptation and connection with neighbours may foster belonging more effectively than standardised designs.

Ultimately, home appears to be both material and emotional, private and social, a place we inhabit and a feeling we create over time.
? c | What does research suggest home involves? | *A sense of control over one's environment | Only physical walls | Expensive furniture | Standardised, unchangeable spaces | The second paragraph explains. | Research suggests that home involves a sense of control
? c | How do migrants often describe home? | *As divided between countries or carried within relationships | As one fixed building | As unimportant | As purely an economic investment | The third paragraph explains. | Migrants often describe home as divided between countries
? c | What do researchers studying homelessness say the absence of home affects? | *Physical health as well as dignity and social belonging | Physical health alone, without altering identity | Material possessions only, leaving dignity intact | Rental security alone, without touching community ties | The fourth paragraph notes that homelessness researchers stress the loss of home affects not only physical health but dignity and social belonging. | affects not only physical health but dignity and social belonging.
? c | What have rising prices turned housing into in many cities? | *A financial asset | A personalised sanctuary | A relational community | A permanent inheritance | The fifth paragraph states that rising prices in many cities have turned housing into a financial asset, hindering long-term settlement. | rising prices have turned housing into a financial asset
? c | How does the writer ultimately describe home? | *Both material and emotional, private and social | Only a building | Only a feeling | Primarily a market commodity | The last paragraph concludes. | home appears to be both material and emotional, private and social

## Paper or screen? | ED
As reading increasingly shifts from paper to screens, researchers have asked whether the medium affects comprehension. The question has practical implications for education, publishing and how people engage with texts.

A substantial body of research, including large analyses combining many studies, has found that people tend to understand informational texts somewhat better when reading on paper than on screens, particularly when under time pressure. The difference appears modest but consistent. Interestingly, readers often feel more confident about their screen reading, overestimating their comprehension.

Several explanations have been proposed. Screens may encourage skimming, a habit developed through browsing online content quickly. The physical experience of paper, including a sense of where information is located in a book, may help readers build a mental map of a text. Digital environments also offer distractions, from notifications to hyperlinks.

However, the picture is nuanced. The disadvantage appears smaller or absent for narrative texts and when readers have ample time. Digital formats offer advantages: adjustable font sizes help readers with visual impairments, searchable texts aid research, and interactive features can support learning. Familiarity may also matter, and the gap could change as reading habits evolve.

Some researchers argue that the key issue is not the medium itself but the type of reading. Deep reading, involving sustained attention, inference and reflection, can occur on screens, but may require deliberate effort to resist habits of rapid scanning.

Educators have drawn various conclusions. Some recommend paper for complex texts requiring careful study, while others focus on teaching students strategies for reading digitally, such as slowing down and annotating.

The research suggests that the future of reading need not be a choice between paper and screens, but rather an understanding of how each can best serve different purposes.
? c | What have large analyses found about informational texts? | *People tend to understand them somewhat better on paper | Screens are always better | There is no difference | Time pressure removes paper's advantage | The second paragraph explains. | people tend to understand informational texts somewhat better when reading on paper than on screens
? c | How confident do readers often feel about their comprehension when reading on screens? | *They often feel more confident, overestimating their comprehension. | They usually feel less confident than when reading printed paper. | They accurately judge their lower retention under time pressure. | They assume digital hyperlinks hinder every kind of narrative reading. | The second paragraph observes that readers often feel more confident when reading on screens, thereby overestimating their actual comprehension. | readers often feel more confident about their screen reading
? c | Why might screens encourage weaker comprehension? | *They may encourage skimming | They are too bright only | Screens make text longer | They force readers to read slowly | The third paragraph explains. | Screens may encourage skimming
? c | Name one advantage of digital formats mentioned. | *Adjustable font sizes | Physical page cues | Distraction-free reading | Higher timed comprehension | The fourth paragraph mentions adjustable font sizes for readers with visual impairments alongside searchable texts and interactive features. | adjustable font sizes help readers with visual impairments
? c | What does the research suggest about the future of reading? | *Understanding how paper and screens serve different purposes | Choosing only paper | Choosing only screens | Replacing deep reading with skimming | The last paragraph concludes. | an understanding of how each can best serve different purposes.
"""


def parse(level, block, first_id):
    passages, n = [], first_id
    for chunk in filter(None, (c.strip() for c in block.strip().split("\n## "))):
        chunk = chunk.removeprefix("## ")
        head, _, body = chunk.partition("\n")
        title, topic = (part.strip() for part in head.split(" | "))
        text_lines, questions = [], []
        for row in body.splitlines():
            if row.startswith("? "):
                kind, prompt, *rest = (part.strip() for part in row[2:].split(" | "))
                q = {"id": f"r{n}q{len(questions) + 1}", "prompt": prompt, "explanation": rest[-2],
                     "evidence": rest[-1]}
                if kind == "c":
                    options = [o.lstrip("*") for o in rest[:-2]]
                    answers = [o.lstrip("*") for o in rest[:-2] if o.startswith("*")]
                    assert len(answers) == 1 and len(options) == 4, (title, prompt)
                    assert len({o.lower() for o in options}) == 4, (title, prompt)
                    q.update(type="choice", options=options, answers=answers)
                elif kind == "s":
                    q.update(type="short", answers=[a.strip() for a in rest[0].split(" / ")])
                else:
                    q.update(type="tfng", answers=[TFNG[rest[0]]])
                questions.append(q)
            else:
                text_lines.append(row.strip())
        text = re.sub(r"\n{3,}", "\n\n", "\n".join(text_lines).strip())
        words = len(text.split())
        assert 150 <= words <= 350, (title, words)
        assert len(questions) == 5, (title, len(questions))
        for q in questions:
            assert q["evidence"] in text, (title, q["evidence"])
        passages.append({"id": f"r{n}", "title": title, "level": level, "topic": TOPICS[topic], "text": text,
                         "questions": [{k: q[k] for k in
                                        ("id", "type", "prompt", "options", "answers", "explanation", "evidence")
                                        if k in q} for q in questions]})
        n += 1
    return passages


def shuffled(passage):
    """Orders each choice question's options by a hash, so the right answer is not always first and a rerun
    gives the same order."""
    for q in passage["questions"]:
        if q["type"] == "choice":
            assert len(q["options"]) == 4 and q["answers"][0] in q["options"], q["id"]
            q["options"].sort(key=lambda o: hashlib.md5(f"{q['id']}|{o}".encode("utf-8")).hexdigest())
    return passage


def main():
    path = pathlib.Path(__file__).resolve().parent.parent / "src" / "data" / "reading.json"
    out = [r for r in json.loads(path.read_text(encoding="utf-8")) if int(r["id"][1:]) <= 6]
    for level, block in PASSAGES.items():
        out += parse(level, block, len(out) + 1)
    out = [shuffled(r) for r in out]
    vi = {}
    for line in filter(None, (l.strip() for l in TRANSLATIONS.read_text(encoding="utf-8").splitlines())):
        row = json.loads(line)
        vi[row["id"]] = row["translation"].strip()
    assert set(vi) == {r["id"] for r in out}, set(vi) ^ {r["id"] for r in out}
    for r in out:
        assert all(q["type"] == "choice" for q in r["questions"]), r["id"]
        paragraphs = lambda text: len([p for p in re.split(r"\n\s*\n", text) if p.strip()])
        assert paragraphs(vi[r["id"]]) == paragraphs(r["text"]), r["id"]
        r["translation"] = vi[r["id"]]
    titles = [r["title"].lower() for r in out]
    assert len(set(titles)) == len(titles), sorted({t for t in titles if titles.count(t) > 1})
    counts = {lv: sum(1 for r in out if r["level"] == lv) for lv in LEVELS}
    for level in PASSAGES:
        assert counts[level] == 50, counts
    path.write_text(json.dumps(out, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(len(out), "passages", counts)


main()
