# -*- coding: utf-8 -*-
"""
Exact parser & reconciler for:
  PDF 1: IPL 2027 | Mega auction ratings (466 players)
  PDF 2: SIM IPL 2027 | All 10 Squads after the Trade Window (224 squad players)

PDF 2 is the authoritative source for players listed in its post-trade squads.
PDF 1's 466-player pool is preserved completely intact with original ratings.
NO ratings are invented or altered.
"""
import json
from pathlib import Path

OUT_DIR = Path(__file__).parent

# ---------------------------------------------------------------------------
# PDF 1: 466 Players — EXACT transcription from all 16 pages
# Format: (no, name, team_or_set, category_or_role, bat, bowl, field, provisional)
# Section A (1..184): Retained players (team_or_set = team code, category = India/Overseas)
# Section B (185..466): Mini-auction shortlist (team_or_set = set no, category = BAT/AR/WK/BOWL)
# ---------------------------------------------------------------------------
PDF1_DATA = [
    # Page 1 (1-23)
    (1, "Akeal Hosein", "CSK", "Overseas", 45, 86, 78, False),
    (2, "Anshul Kamboj", "CSK", "India", 30, 76, 73, False),
    (3, "Ayush Mhatre", "CSK", "India", 80, 25, 75, False),
    (4, "Dewald Brevis", "CSK", "Overseas", 87, 35, 85, False),
    (5, "Gurjapneet Singh", "CSK", "India", 20, 70, 69, False),
    (6, "Jack Edwards", "CSK", "Overseas", 70, 75, 78, False),
    (7, "Jamie Overton", "CSK", "Overseas", 66, 80, 78, False),
    (8, "Kartik Sharma", "CSK", "India", 72, 5, 73, False),
    (9, "Liam Livingstone", "CSK", "Overseas", 85, 70, 85, False),
    (10, "Mukesh Choudhary", "CSK", "India", 15, 74, 70, False),
    (11, "Noor Ahmad", "CSK", "Overseas", 18, 89, 76, False),
    (12, "Rahul Chahar", "CSK", "India", 25, 80, 73, False),
    (13, "Ramakrishna Ghosh", "CSK", "India", 45, 69, 72, False),
    (14, "Ruturaj Gaikwad", "CSK", "India", 89, 12, 82, False),
    (15, "Sanju Samson", "CSK", "India", 91, 5, 88, False),
    (16, "Sarfaraz Khan", "CSK", "India", 78, 10, 73, False),
    (17, "Shivam Dube", "CSK", "India", 85, 45, 75, False),
    (18, "Shreyas Gopal", "CSK", "India", 48, 75, 73, False),
    (19, "Urvil Patel", "CSK", "India", 80, 5, 77, False),
    (20, "Ashutosh Sharma", "DC", "India", 80, 10, 77, False),
    (21, "Auqib Dar", "DC", "India", 56, 69, 72, False),
    (22, "Axar Patel", "DC", "India", 79, 89, 88, False),
    (23, "David Miller", "DC", "Overseas", 84, 5, 85, False),
    # Page 2 (24-53)
    (24, "KL Rahul", "DC", "India", 91, 5, 88, False),
    (25, "Kyle Jamieson", "DC", "Overseas", 43, 82, 75, False),
    (26, "Lungisani Ngidi", "DC", "Overseas", 15, 85, 74, False),
    (27, "Madhav Tiwari", "DC", "India", 48, 68, 72, False),
    (28, "Mukesh Kumar", "DC", "India", 12, 80, 71, False),
    (29, "Prithvi Shaw", "DC", "India", 79, 10, 70, False),
    (30, "Rishabh Pant", "DC", "India", 88, 5, 87, False),
    (31, "Sameer Rizvi", "DC", "India", 77, 25, 76, False),
    (32, "Tripurana Vijay", "DC", "India", 40, 70, 72, False),
    (33, "Tristan Stubbs", "DC", "Overseas", 87, 30, 90, False),
    (34, "Vipraj Nigam", "DC", "India", 52, 78, 77, False),
    (35, "Zeeshan Ansari", "DC", "India", 20, 74, 72, False),
    (36, "Anuj Rawat", "GT", "India", 73, 5, 80, False),
    (37, "Ashok Sharma", "GT", "India", 15, 74, 73, False),
    (38, "Glenn Phillips", "GT", "Overseas", 82, 70, 98, False),
    (39, "Gurnoor Singh Brar", "GT", "India", 20, 74, 73, False),
    (40, "Harshal Patel", "GT", "India", 36, 84, 75, False),
    (41, "Jason Holder", "GT", "Overseas", 70, 85, 81, False),
    (42, "Jayant Yadav", "GT", "India", 48, 72, 76, False),
    (43, "Jos Buttler", "GT", "Overseas", 92, 5, 88, False),
    (44, "Kagiso Rabada", "GT", "Overseas", 30, 95, 78, False),
    (45, "Kumar Kushagra", "GT", "India", 70, 5, 76, False),
    (46, "Manav Suthar", "GT", "India", 42, 78, 75, False),
    (47, "Mohammad Siraj", "GT", "India", 15, 87, 76, False),
    (48, "Mohd. Arshad Khan", "GT", "India", 50, 73, 74, False),
    (49, "Nishant Sindhu", "GT", "India", 68, 67, 76, False),
    (50, "Prasidh Krishna", "GT", "India", 12, 84, 75, False),
    (51, "R. Sai Kishore", "GT", "India", 35, 85, 78, False),
    (52, "Rahul Tewatia", "GT", "India", 78, 40, 79, False),
    (53, "Rashid Khan", "GT", "Overseas", 55, 94, 85, False),
    # Page 3 (54-83)
    (54, "Sai Sudharsan", "GT", "India", 91, 10, 82, False),
    (55, "Shubman Gill", "GT", "India", 93, 12, 85, False),
    (56, "Tom Banton", "GT", "Overseas", 83, 5, 81, False),
    (57, "Washington Sundar", "GT", "India", 74, 83, 82, False),
    (58, "Angkrish Raghuvanshi", "KKR", "India", 79, 20, 80, False),
    (59, "Anukul Roy", "KKR", "India", 61, 76, 78, False),
    (60, "Cameron Green", "KKR", "Overseas", 86, 78, 88, False),
    (61, "Finn Allen", "KKR", "Overseas", 89, 5, 80, False),
    (62, "Harshit Rana", "KKR", "India", 42, 83, 79, False),
    (63, "Kartik Tyagi", "KKR", "India", 15, 73, 75, False),
    (64, "Manish Pandey", "KKR", "India", 72, 10, 88, False),
    (65, "Prashant Solanki", "KKR", "India", 20, 71, 73, False),
    (66, "Ramandeep Singh", "KKR", "India", 76, 60, 89, False),
    (67, "Rinku Singh", "KKR", "India", 87, 10, 88, False),
    (68, "Rovman Powell", "KKR", "Overseas", 80, 25, 81, False),
    (69, "Sarthak Ranjan", "KKR", "India", 65, 15, 72, False),
    (70, "Saurabh Dubey", "KKR", "India", 15, 70, 72, False),
    (71, "Sunil Narine", "KKR", "Overseas", 78, 94, 75, False),
    (72, "Tim Seifert", "KKR", "Overseas", 84, 5, 85, False),
    (73, "Vaibhav Arora", "KKR", "India", 15, 82, 75, False),
    (74, "Varun Chakaravarthy", "KKR", "India", 15, 93, 76, False),
    (75, "Abdul Samad", "LSG", "India", 76, 20, 77, False),
    (76, "Aiden Markram", "LSG", "Overseas", 86, 64, 89, False),
    (77, "Akash Singh", "LSG", "India", 15, 73, 72, False),
    (78, "Akshat Raghuwanshi", "LSG", "India", 67, 20, 73, False),
    (79, "Arjun Tendulkar", "LSG", "India", 35, 70, 74, False),
    (80, "Arshin Kulkarni", "LSG", "India", 69, 65, 77, False),
    (81, "Ayush Badoni", "LSG", "India", 81, 50, 83, False),
    (82, "Digvesh Rathi", "LSG", "India", 15, 82, 75, False),
    (83, "Josh Inglis", "LSG", "Overseas", 88, 5, 87, False),
    # Page 4 (84-113)
    (84, "Kuldeep Yadav", "LSG", "India", 20, 92, 77, False),
    (85, "Mayank Yadav", "LSG", "India", 10, 83, 74, False),
    (86, "Mitchell Marsh", "LSG", "Overseas", 90, 60, 80, False),
    (87, "Mohsin Khan", "LSG", "India", 20, 80, 73, False),
    (88, "Mukul Choudhary", "LSG", "India", 74, 5, 75, False),
    (89, "Nicholas Pooran", "LSG", "Overseas", 94, 5, 86, False),
    (90, "Prince Yadav", "LSG", "India", 18, 78, 75, False),
    (91, "Sam Curran", "LSG", "Overseas", 78, 85, 85, False),
    (92, "Shahbaz Ahmed", "LSG", "India", 68, 78, 79, False),
    (93, "Arshdeep Singh", "MI", "India", 15, 91, 77, False),
    (94, "Ashwani Kumar", "MI", "India", 15, 77, 73, False),
    (95, "Corbin Bosch", "MI", "Overseas", 65, 79, 78, False),
    (96, "Jasprit Bumrah", "MI", "India", 12, 97, 72, False),
    (97, "Mitchell Santner", "MI", "Overseas", 72, 90, 88, False),
    (98, "Naman Dhir", "MI", "India", 81, 55, 82, False),
    (99, "Quinton de Kock", "MI", "Overseas", 87, 5, 88, False),
    (100, "Raghu Sharma", "MI", "India", 20, 72, 72, False),
    (101, "Raj Angad Bawa", "MI", "India", 65, 71, 79, False),
    (102, "Rohit Sharma", "MI", "India", 88, 10, 76, False),
    (103, "Ryan Rickelton", "MI", "Overseas", 85, 5, 84, False),
    (104, "Shardul Thakur", "MI", "India", 55, 81, 78, False),
    (105, "Sherfane Rutherford", "MI", "Overseas", 83, 20, 81, False),
    (106, "Suryakumar Yadav", "MI", "India", 93, 10, 89, False),
    (107, "Tilak Varma", "MI", "India", 90, 45, 86, False),
    (108, "Will Jacks", "MI", "Overseas", 86, 70, 85, False),
    (109, "Azmatullah Omarzai", "PBKS", "Overseas", 76, 84, 82, False),
    (110, "Ben Dwarshuis", "PBKS", "Overseas", 45, 82, 78, False),
    (111, "Cooper Connolly", "PBKS", "Overseas", 74, 70, 83, False),
    (112, "Hardik Pandya", "PBKS", "India", 82, 83, 88, False),
    (113, "Harnoor Pannu", "PBKS", "India", 69, 15, 75, False),
    # Page 5 (114-143)
    (114, "Harpreet Brar", "PBKS", "India", 53, 80, 79, False),
    (115, "Marco Jansen", "PBKS", "Overseas", 66, 88, 82, False),
    (116, "Marcus Stoinis", "PBKS", "Overseas", 84, 65, 85, False),
    (117, "Musheer Khan", "PBKS", "India", 70, 65, 78, False),
    (118, "Prabhsimran Singh", "PBKS", "India", 85, 5, 83, False),
    (119, "Priyansh Arya", "PBKS", "India", 88, 15, 80, False),
    (120, "Shashank Singh", "PBKS", "India", 83, 25, 83, False),
    (121, "Shreyas Iyer", "PBKS", "India", 91, 15, 86, False),
    (122, "Suryansh Shedge", "PBKS", "India", 70, 60, 77, False),
    (123, "Vishnu Vinod", "PBKS", "India", 73, 5, 80, False),
    (124, "Vyshak Vijaykumar", "PBKS", "India", 30, 77, 76, False),
    (125, "Xavier Bartlett", "PBKS", "Overseas", 42, 85, 80, False),
    (126, "Yash Thakur", "PBKS", "India", 25, 78, 74, False),
    (127, "Yuzvendra Chahal", "PBKS", "India", 12, 90, 76, False),
    (128, "Aman Rao Perala", "RR", "India", 69, 15, 74, False),
    (129, "Brijesh Sharma", "RR", "India", 15, 73, 73, False),
    (130, "Dasun Shanaka", "RR", "Overseas", 74, 68, 82, False),
    (131, "Dhruv Jurel", "RR", "India", 85, 5, 87, False),
    (132, "Donovan Ferreira", "RR", "Overseas", 81, 45, 87, False),
    (133, "Jofra Archer", "RR", "Overseas", 38, 94, 82, False),
    (134, "Lhuan-dre Pretorius", "RR", "Overseas", 85, 10, 81, False),
    (135, "Manimaran Siddharth", "RR", "India", 20, 77, 74, False),
    (136, "Mohammed Shami", "RR", "India", 20, 83, 72, False),
    (137, "Nandre Burger", "RR", "Overseas", 15, 83, 76, False),
    (138, "Ravi Bishnoi", "RR", "India", 25, 87, 85, False),
    (139, "Ravindra Jadeja", "RR", "India", 76, 85, 97, False),
    (140, "Riyan Parag", "RR", "India", 86, 60, 87, False),
    (141, "Sandeep Sharma", "RR", "India", 15, 86, 75, False),
    (142, "Shubham Dubey", "RR", "India", 76, 10, 76, False),
    (143, "Sushant Mishra", "RR", "India", 15, 71, 72, False),
    # Page 6 (144-173)
    (144, "Vaibhav Sooryavanshi", "RR", "India", 93, 15, 73, False),
    (145, "Yash Raj Punja", "RR", "India", 20, 69, 71, False),
    (146, "Yashasvi Jaiswal", "RR", "India", 93, 15, 85, False),
    (147, "Abhinandan Singh", "RCB", "India", 15, 70, 72, False),
    (148, "Bhuvneshwar Kumar", "RCB", "India", 25, 93, 75, False),
    (149, "Devdutt Padikkal", "RCB", "India", 82, 10, 80, False),
    (150, "Jacob Duffy", "RCB", "Overseas", 15, 87, 75, False),
    (151, "Jitesh Sharma", "RCB", "India", 84, 5, 88, False),
    (152, "Jordan Cox", "RCB", "Overseas", 83, 5, 86, False),
    (153, "Josh Hazlewood", "RCB", "Overseas", 15, 94, 78, False),
    (154, "Kanishk Chouhan", "RCB", "India", 58, 68, 74, False),
    (155, "Krunal Pandya", "RCB", "India", 73, 85, 85, False),
    (156, "Nuwan Thushara", "RCB", "Overseas", 12, 85, 73, False),
    (157, "Phil Salt", "RCB", "Overseas", 92, 5, 87, False),
    (158, "Rajat Patidar", "RCB", "India", 89, 15, 83, False),
    (159, "Rasikh Dar", "RCB", "India", 25, 77, 75, False),
    (160, "Romario Shepherd", "RCB", "Overseas", 78, 80, 84, False),
    (161, "Suyash Sharma", "RCB", "India", 15, 80, 76, False),
    (162, "Tim David", "RCB", "Overseas", 87, 20, 83, False),
    (163, "Venkatesh Iyer", "RCB", "India", 80, 55, 81, False),
    (164, "Vicky Ostwal", "RCB", "India", 25, 72, 74, False),
    (165, "Virat Kohli", "RCB", "India", 95, 15, 87, False),
    (166, "Yash Dayal", "RCB", "India", 15, 80, 75, False),
    (167, "Abhishek Sharma", "SRH", "India", 94, 64, 81, False),
    (168, "Aniket Verma", "SRH", "India", 79, 15, 77, False),
    (169, "Brydon Carse", "SRH", "Overseas", 48, 82, 82, False),
    (170, "Eshan Malinga", "SRH", "Overseas", 15, 79, 74, False),
    (171, "Harsh Dubey", "SRH", "India", 52, 79, 77, False),
    (172, "Heinrich Klaasen", "SRH", "Overseas", 94, 5, 87, False),
    (173, "Ishan Kishan", "SRH", "India", 90, 5, 86, False),
    # Page 7 (174-200)
    (174, "Khaleel Ahmed", "SRH", "India", 15, 83, 74, False),
    (175, "Krains Fuletra", "SRH", "India", 20, 68, 71, False),
    (176, "Nathan Ellis", "SRH", "Overseas", 20, 88, 78, False),
    (177, "Nitish Kumar Reddy", "SRH", "India", 79, 68, 83, False),
    (178, "Pat Cummins", "SRH", "Overseas", 59, 91, 83, False),
    (179, "Praful Hinge", "SRH", "India", 15, 70, 72, False),
    (180, "Sakib Hussain", "SRH", "India", 15, 74, 73, False),
    (181, "Salil Arora", "SRH", "India", 72, 5, 75, False),
    (182, "Shivang Kumar", "SRH", "India", 45, 70, 74, False),
    (183, "Smaran Ravichandran", "SRH", "India", 76, 15, 78, False),
    (184, "T. Natarajan", "SRH", "India", 10, 84, 73, False),
    # Section B: Mini-auction shortlist (185..466)
    (185, "Bevon Jacobs", "1", "BAT", 77, 10, 79, False),
    (186, "Daryl Mitchell", "1", "BAT", 85, 45, 83, False),
    (187, "Jake Fraser-McGurk", "1", "BAT", 82, 10, 80, False),
    (188, "Karun Nair", "1", "BAT", 79, 15, 77, False),
    (189, "Pathum Nissanka", "1", "BAT", 88, 10, 83, False),
    (190, "Shimron Hetmyer", "1", "BAT", 85, 5, 84, False),
    (191, "Sineth Jayawardena", "1", "BAT", 65, 15, 72, True),
    (192, "Ben Stokes", "2", "AR", 81, 70, 83, False),
    (193, "Deepak Hooda", "2", "AR", 72, 55, 77, False),
    (194, "Dian Forrester", "2", "AR", 57, 65, 73, True),
    (195, "Duan Jansen", "2", "AR", 42, 74, 75, False),
    (196, "Nathan Smith", "2", "AR", 62, 79, 79, False),
    (197, "Rachin Ravindra", "2", "AR", 84, 70, 83, False),
    (198, "Shamar Springer", "2", "AR", 59, 75, 78, False),
    (199, "Wanindu Hasaranga", "2", "AR", 69, 92, 85, False),
    (200, "Connor Esterhuizen", "3", "WK", 65, 5, 74, True),
    # Page 8 (201-230)
    (201, "Kusal Mendis", "3", "WK", 86, 5, 85, False),
    (202, "Rahul Tripathi", "3", "WK", 75, 10, 82, False),
    (203, "Shai Hope", "3", "WK", 86, 5, 85, False),
    (204, "Akash Deep", "4", "BOWL", 25, 79, 75, False),
    (205, "Anrich Nortje", "4", "BOWL", 15, 83, 77, False),
    (206, "Avesh Khan", "4", "BOWL", 15, 83, 74, False),
    (207, "Deepak Chahar", "4", "BOWL", 43, 82, 76, False),
    (208, "Jaydev Unadkat", "4", "BOWL", 35, 77, 74, False),
    (209, "Matheesha Pathirana", "4", "BOWL", 10, 89, 73, False),
    (210, "Trent Boult", "4", "BOWL", 15, 90, 78, False),
    (211, "Tushar Deshpande", "4", "BOWL", 15, 80, 74, False),
    (212, "Allah Mohammad Ghazanfar", "5", "BOWL", 25, 84, 76, False),
    (213, "Arab Gul", "5", "BOWL", 18, 67, 72, True),
    (214, "Maheesh Theekshana", "5", "BOWL", 25, 88, 76, False),
    (215, "Mujeeb Ur Rahman", "5", "BOWL", 20, 86, 75, False),
    (216, "Himmat Singh", "6", "BAT", 72, 20, 76, False),
    (217, "Mahipal Lomror", "6", "BAT", 75, 50, 77, False),
    (218, "Nitish Rana", "6", "BAT", 80, 55, 80, False),
    (219, "Pukhraj Mann", "6", "BAT", 65, 15, 72, True),
    (220, "Sahil Parakh", "6", "BAT", 65, 15, 72, True),
    (221, "Shahrukh Khan", "6", "BAT", 80, 45, 80, False),
    (222, "Uday Saharan", "6", "BAT", 65, 15, 72, True),
    (223, "Yash Dhull", "6", "BAT", 73, 15, 76, False),
    (224, "Khilan Patel", "7", "AR", 57, 65, 73, True),
    (225, "Krish Bhagat", "7", "AR", 57, 65, 73, True),
    (226, "M Hemanth Reddy", "7", "AR", 57, 65, 73, True),
    (227, "Manvanth Kumar", "7", "AR", 57, 65, 73, True),
    (228, "Nehal Wadhera", "7", "AR", 80, 35, 80, False),
    (229, "Prashant Veer", "7", "AR", 69, 69, 76, False),
    (230, "Sukhdeep Singh Bajwa", "7", "AR", 57, 65, 73, True),
    # Page 9 (231-260)
    (231, "Vikalp Tiwari", "7", "AR", 57, 65, 73, True),
    (232, "Abishek Porel", "8", "WK", 81, 5, 83, False),
    (233, "Bipin Saurabh", "8", "WK", 65, 5, 74, True),
    (234, "Mohammed Azharuddeen", "8", "WK", 74, 5, 79, False),
    (235, "Ravi Singh", "8", "WK", 65, 5, 74, True),
    (236, "SDNV Prasad", "8", "WK", 65, 5, 74, True),
    (237, "Siddharth Joon", "8", "WK", 65, 5, 74, True),
    (238, "Tejasvi Dahiya", "8", "WK", 65, 5, 74, True),
    (239, "Yash Dalal", "8", "WK", 65, 5, 74, True),
    (240, "Abhilash Shetty", "9", "BOWL", 18, 67, 72, True),
    (241, "Mohammed Izhar", "9", "BOWL", 18, 67, 72, True),
    (242, "Money Grewal", "9", "BOWL", 18, 67, 72, True),
    (243, "Naman Tiwari", "9", "BOWL", 15, 72, 73, False),
    (244, "Onkar Tarmale", "9", "BOWL", 18, 67, 72, True),
    (245, "Pratyush Kumar", "9", "BOWL", 18, 67, 72, True),
    (246, "Raj Limbani", "9", "BOWL", 20, 73, 74, False),
    (247, "Satyanarayana Raju", "9", "BOWL", 18, 67, 72, True),
    (248, "Badal Rawat", "10", "BOWL", 18, 67, 72, True),
    (249, "Bailapudi Yeswanth", "10", "BOWL", 18, 67, 72, True),
    (250, "Gurdeep Singh Sodhi", "10", "BOWL", 18, 67, 72, True),
    (251, "Kartik Chadha", "10", "BOWL", 18, 67, 72, True),
    (252, "Kumar Kartikeya", "10", "BOWL", 20, 78, 74, False),
    (253, "Mayank Markande", "10", "BOWL", 20, 80, 75, False),
    (254, "Satvik Deswal", "10", "BOWL", 18, 67, 72, True),
    (255, "Shivam Shukla", "10", "BOWL", 18, 67, 72, True),
    (256, "Dan Lawrence", "11", "AR", 77, 58, 80, False),
    (257, "James Coles", "11", "AR", 72, 68, 79, False),
    (258, "Keemo Paul", "11", "AR", 59, 75, 80, False),
    (259, "Michael Bracewell", "11", "AR", 78, 83, 84, False),
    (260, "Nikhil Chaudhary", "11", "AR", 74, 68, 80, False),
    # Page 10 (261-290)
    (261, "Tom Curran", "11", "AR", 66, 79, 80, False),
    (262, "Wiaan Mulder", "11", "AR", 72, 77, 81, False),
    (263, "Will Sutherland", "11", "AR", 66, 78, 81, False),
    (264, "Kuldeep Sen", "12", "BOWL", 15, 77, 73, False),
    (265, "Mahli Beardman", "12", "BOWL", 15, 73, 74, False),
    (266, "Riley Meredith", "12", "BOWL", 15, 81, 76, False),
    (267, "Shamar Joseph", "12", "BOWL", 20, 79, 78, False),
    (268, "Shivam Mavi", "12", "BOWL", 25, 76, 76, False),
    (269, "Sonny Baker", "12", "BOWL", 15, 75, 75, False),
    (270, "Spencer Johnson", "12", "BOWL", 15, 84, 77, False),
    (271, "Umran Malik", "12", "BOWL", 10, 76, 74, False),
    (272, "Aaryavir Sehwag", "13", "BAT", 65, 15, 72, True),
    (273, "Abhinav Manohar", "13", "BAT", 77, 15, 77, False),
    (274, "Ashwin Hebbar", "13", "BAT", 73, 35, 76, False),
    (275, "Atharva Taide", "13", "BAT", 74, 30, 77, False),
    (276, "Balasubramaniam Sachin", "13", "BAT", 65, 15, 72, True),
    (277, "Kodimela Himateja", "13", "BAT", 65, 15, 72, True),
    (278, "Shikhar Mohan", "13", "BAT", 65, 15, 72, True),
    (279, "Vihaan Malhotra", "13", "BAT", 65, 15, 72, True),
    (280, "Emanjot Singh Chahal", "14", "AR", 57, 65, 73, True),
    (281, "Karan Lal", "14", "AR", 57, 65, 73, True),
    (282, "Mangesh Yadav", "14", "AR", 57, 65, 73, True),
    (283, "Md Kounain Quraishi", "14", "AR", 57, 65, 73, True),
    (284, "Nachiket Bhute", "14", "AR", 57, 65, 73, True),
    (285, "Samant Jakhar", "14", "AR", 57, 65, 73, True),
    (286, "Sanvir Singh", "14", "AR", 71, 58, 76, False),
    (287, "Yudhvir Singh", "14", "AR", 48, 76, 76, False),
    (288, "Andries Gous", "15", "WK", 81, 5, 83, False),
    (289, "Aryan Juyal", "15", "WK", 73, 5, 78, False),
    (290, "Harvansh Pangalia", "15", "WK", 65, 5, 74, True),
    # Page 11 (291-320)
    (291, "Harvik Desai", "15", "WK", 73, 5, 79, False),
    (292, "Kunal Chandela", "15", "WK", 65, 5, 74, True),
    (293, "Kunal Singh Rathore", "15", "WK", 71, 5, 77, False),
    (294, "Robin Minz", "15", "WK", 70, 5, 77, False),
    (295, "Ruchit Ahir", "15", "WK", 65, 5, 74, True),
    (296, "Chetan Sakariya", "16", "BOWL", 15, 77, 74, False),
    (297, "Harsh Raj", "16", "BOWL", 18, 67, 72, True),
    (298, "Ishant Sharma", "16", "BOWL", 15, 76, 70, False),
    (299, "M Nidheesh", "16", "BOWL", 18, 67, 72, True),
    (300, "Rishabh Rajput", "16", "BOWL", 18, 67, 72, True),
    (301, "Safvan Patel", "16", "BOWL", 18, 67, 72, True),
    (302, "Simarjeet Singh", "16", "BOWL", 15, 78, 75, False),
    (303, "Vivek Shelar", "16", "BOWL", 18, 67, 72, True),
    (304, "Amit Kumar", "17", "BOWL", 18, 67, 72, True),
    (305, "Jhathavedh Subramanyan", "17", "BOWL", 20, 73, 74, False),
    (306, "Karthik B Nair", "17", "BOWL", 18, 67, 72, True),
    (307, "Mohit Rathee", "17", "BOWL", 38, 73, 75, False),
    (308, "Rahul Bhutra", "17", "BOWL", 18, 67, 72, True),
    (309, "Rohan Bhutra", "17", "BOWL", 18, 67, 72, True),
    (310, "Vignesh Puthur", "17", "BOWL", 20, 76, 75, False),
    (311, "Vishal Nishad", "17", "BOWL", 18, 67, 72, True),
    (312, "Daniel Sams", "18", "AR", 65, 81, 79, False),
    (313, "David Wiese", "18", "AR", 75, 76, 78, False),
    (314, "Matthew Forde", "18", "AR", 55, 80, 79, False),
    (315, "Mohammad Nabi", "18", "AR", 75, 80, 79, False),
    (316, "Nqobani Mokoena", "18", "AR", 57, 65, 73, True),
    (317, "Roston Chase", "18", "AR", 76, 76, 81, False),
    (318, "Adam Milne", "19", "BOWL", 15, 84, 77, False),
    (319, "Blessing Muzarabani", "19", "BOWL", 15, 86, 77, False),
    (320, "Dilshan Madushanka", "19", "BOWL", 12, 80, 74, False),
    # Page 12 (321-350)
    (321, "Fazalhaq Farooqi", "19", "BOWL", 10, 86, 74, False),
    (322, "Gerald Coetzee", "19", "BOWL", 35, 85, 80, False),
    (323, "Ottneil Baartman", "19", "BOWL", 15, 83, 76, False),
    (324, "Umesh Yadav", "19", "BOWL", 20, 75, 72, False),
    (325, "Will O'Rourke", "19", "BOWL", 12, 83, 76, False),
    (326, "Ajay Mandal", "20", "BAT", 52, 72, 75, False),
    (327, "Aman Mokhade", "20", "BAT", 65, 15, 72, True),
    (328, "Ankit Kumar", "20", "BAT", 65, 15, 72, True),
    (329, "Anmolpreet Singh", "20", "BAT", 73, 15, 77, False),
    (330, "Jay Jain", "20", "BAT", 65, 15, 72, True),
    (331, "Manan Vohra", "20", "BAT", 73, 10, 76, False),
    (332, "Paul Walter", "20", "BAT", 75, 72, 80, False),
    (333, "Rahul Kumar", "20", "BAT", 65, 15, 72, True),
    (334, "Arjun Rajput", "21", "AR", 57, 65, 73, True),
    (335, "Ayush Vartak", "21", "AR", 57, 65, 73, True),
    (336, "Deepesh Devendran", "21", "AR", 57, 65, 73, True),
    (337, "Kartik Yadav", "21", "AR", 57, 65, 73, True),
    (338, "Mohit Ulva", "21", "AR", 57, 65, 73, True),
    (339, "R S Ambrish", "21", "AR", 57, 65, 73, True),
    (340, "Tripuresh Singh", "21", "AR", 57, 65, 73, True),
    (341, "Varun Bisht", "21", "AR", 57, 65, 73, True),
    (342, "Abhishek Pathak", "22", "WK", 65, 5, 74, True),
    (343, "Aditya Raval", "22", "WK", 65, 5, 74, True),
    (344, "Ashish Siwach", "22", "WK", 65, 5, 74, True),
    (345, "Athish SR", "22", "WK", 65, 5, 74, True),
    (346, "Dinesh Bana", "22", "WK", 70, 5, 78, False),
    (347, "Hardik Tamore", "22", "WK", 65, 5, 74, True),
    (348, "Rituraj Sharma", "22", "WK", 65, 5, 74, True),
    (349, "Tushar Raheja", "22", "WK", 76, 5, 79, False),
    (350, "Jakeem Pollard", "23", "BOWL", 18, 67, 72, True),
    # Page 13 (351-380)
    (351, "KM Asif", "23", "BOWL", 15, 75, 73, False),
    (352, "Kuldip Yadav", "23", "BOWL", 15, 72, 73, False),
    (353, "Navpreet Singh", "23", "BOWL", 18, 67, 72, True),
    (354, "Pranav Ragavendra", "23", "BOWL", 18, 67, 72, True),
    (355, "Sahil Bhaskar", "23", "BOWL", 18, 67, 72, True),
    (356, "Sayan Ghosh", "23", "BOWL", 15, 73, 73, False),
    (357, "Tom Balkin", "23", "BOWL", 18, 67, 72, True),
    (358, "Aniket Rahal", "24", "BOWL", 18, 67, 72, True),
    (359, "Jassinder Singh", "24", "BOWL", 18, 67, 72, True),
    (360, "Jikku Bright", "24", "BOWL", 18, 67, 72, True),
    (361, "Jishan Adil", "24", "BOWL", 18, 67, 72, True),
    (362, "Khairullah Nikmal", "24", "BOWL", 18, 67, 72, True),
    (363, "Mayur Patel", "24", "BOWL", 18, 67, 72, True),
    (364, "Ramesh Kumar", "24", "BOWL", 18, 67, 72, True),
    (365, "Tejpreet Singh", "24", "BOWL", 18, 67, 72, True),
    (366, "Chris Green", "25", "AR", 63, 83, 83, False),
    (367, "Dunith Wellalage", "25", "AR", 66, 82, 83, False),
    (368, "Eathan Bosch", "25", "AR", 55, 78, 79, False),
    (369, "Jason Smith", "25", "AR", 73, 63, 79, False),
    (370, "Zak Foulkes", "25", "AR", 48, 80, 80, False),
    (371, "Billy Stanlake", "26", "BOWL", 10, 75, 73, False),
    (372, "Dushmantha Chameera", "26", "BOWL", 15, 81, 75, False),
    (373, "Kwena Maphaka", "26", "BOWL", 15, 81, 77, False),
    (374, "Lizaad Williams", "26", "BOWL", 15, 80, 76, False),
    (375, "Matthew Fisher", "26", "BOWL", 15, 76, 75, False),
    (376, "Aarya Desai", "27", "BAT", 65, 15, 72, True),
    (377, "Adarsh Singh", "27", "BAT", 65, 15, 72, True),
    (378, "Danish Malewar", "27", "BAT", 70, 15, 75, False),
    (379, "Parth Choudhary", "27", "BAT", 65, 15, 72, True),
    (380, "Rohan Kunnummal", "27", "BAT", 77, 15, 77, False),
    # Page 14 (381-410)
    (381, "Sachin Yadav", "27", "BAT", 65, 15, 72, True),
    (382, "Salman Nizar", "27", "BAT", 75, 15, 76, False),
    (383, "Yajas Sharma", "27", "BAT", 65, 15, 72, True),
    (384, "Aman Bhadoriya", "28", "AR", 57, 65, 73, True),
    (385, "Arjun Azad", "28", "AR", 57, 65, 73, True),
    (386, "Aryaman Singh", "28", "AR", 57, 65, 73, True),
    (387, "Maxwell Swaminathan", "28", "AR", 57, 65, 73, True),
    (388, "Pugazhendi Akash", "28", "AR", 57, 65, 73, True),
    (389, "Ritik Tada", "28", "AR", 57, 65, 73, True),
    (390, "Sunny Sandhu", "28", "AR", 60, 70, 77, False),
    (391, "Yash Kadam", "28", "AR", 57, 65, 73, True),
    (392, "Anshuman Hooda", "29", "BOWL", 18, 67, 72, True),
    (393, "Arbind Rai", "29", "BOWL", 18, 67, 72, True),
    (394, "Atif Mushtaq", "29", "BOWL", 18, 67, 72, True),
    (395, "Ishant Bhardwaj", "29", "BOWL", 18, 67, 72, True),
    (396, "JJ Basson", "29", "BOWL", 18, 67, 72, True),
    (397, "Rakshan Readdi", "29", "BOWL", 18, 67, 72, True),
    (398, "Vidwath Kaverappa", "29", "BOWL", 15, 78, 75, False),
    (399, "Vijay Kumar", "29", "BOWL", 18, 67, 72, True),
    (400, "Blair Tickner", "30", "BOWL", 15, 76, 75, False),
    (401, "Jayden Seales", "30", "BOWL", 15, 81, 77, False),
    (402, "Matthew Potts", "30", "BOWL", 25, 80, 77, False),
    (403, "Reece Topley", "30", "BOWL", 15, 84, 76, False),
    (404, "Richard Gleeson", "30", "BOWL", 10, 78, 73, False),
    (405, "Anirudh Singh", "31", "BAT", 65, 15, 72, True),
    (406, "Anmol Sharma", "31", "BAT", 65, 15, 72, True),
    (407, "Matthew de Villiers", "31", "BAT", 65, 15, 72, True),
    (408, "Musaif Ajaz", "31", "BAT", 65, 15, 72, True),
    (409, "Rahul Raj Namala", "31", "BAT", 65, 15, 72, True),
    (410, "Atharva Ankolekar", "32", "AR", 55, 74, 77, False),
    # Page 15 (411-440)
    (411, "Daksh Kamra", "32", "AR", 57, 65, 73, True),
    (412, "Dev Lakra", "32", "AR", 57, 65, 73, True),
    (413, "Eden Apple Tom", "32", "AR", 57, 65, 73, True),
    (414, "Jordan Thompson", "32", "AR", 65, 78, 80, False),
    (415, "Madhav Singh Pathania", "32", "AR", 57, 65, 73, True),
    (416, "Sairaj Patil", "32", "AR", 57, 65, 73, True),
    (417, "Swapnil Singh", "32", "AR", 58, 76, 77, False),
    (418, "Divansh Rawat", "33", "BOWL", 18, 67, 72, True),
    (419, "Ganesh Suthar", "33", "BOWL", 18, 67, 72, True),
    (420, "Jitender Rana", "33", "BOWL", 18, 67, 72, True),
    (421, "Lalit Yadav", "33", "BOWL", 18, 67, 72, True),
    (422, "Manit Jasrotia", "33", "BOWL", 18, 67, 72, True),
    (423, "Parush Mandal", "33", "BOWL", 18, 67, 72, True),
    (424, "Dheeraj Kumar", "34", "BAT", 65, 15, 72, True),
    (425, "S Sooraj Varma", "34", "BAT", 65, 15, 72, True),
    (426, "Shubham Khajuria", "34", "BAT", 77, 20, 77, False),
    (427, "Sumeir Zaveri", "34", "BAT", 65, 15, 72, True),
    (428, "Yash Bhatia", "34", "BAT", 65, 15, 72, True),
    (429, "Aman Khan", "35", "AR", 68, 65, 79, False),
    (430, "Atit Sheth", "35", "AR", 52, 76, 76, False),
    (431, "Chiragvir Dhindsa", "35", "AR", 57, 65, 73, True),
    (432, "Hrithik Shokeen", "35", "AR", 48, 76, 77, False),
    (433, "Mayank Rawat", "35", "AR", 57, 65, 73, True),
    (434, "Praveen Dubey", "35", "AR", 35, 73, 75, False),
    (435, "Tanush Kotian", "35", "AR", 62, 75, 77, False),
    (436, "Yuvraj Chaudhary", "35", "AR", 57, 65, 73, True),
    (437, "Ajay Yadav", "36", "BOWL", 18, 67, 72, True),
    (438, "Gideon Peters", "36", "BOWL", 18, 67, 72, True),
    (439, "Harsh Tanna", "36", "BOWL", 18, 67, 72, True),
    (440, "Irfan Umair", "36", "BOWL", 18, 67, 72, True),
    # Page 16 (441-466)
    (441, "Sayed Irfan Aftab", "36", "BOWL", 18, 67, 72, True),
    (442, "Sunil Kumar", "36", "BOWL", 18, 67, 72, True),
    (443, "Divyansh Joshi", "37", "AR", 57, 65, 73, True),
    (444, "Kartik Siddhu", "37", "AR", 57, 65, 73, True),
    (445, "R Rajkumar", "37", "AR", 57, 65, 73, True),
    (446, "Rajandeep Singh", "37", "AR", 57, 65, 73, True),
    (447, "Sammar Gajjar", "37", "AR", 57, 65, 73, True),
    (448, "Shubhang Hegde", "37", "AR", 57, 74, 77, False),
    (449, "Vanshaj Sharma", "37", "AR", 57, 65, 73, True),
    (450, "Yash Dabas", "37", "AR", 57, 65, 73, True),
    (451, "Amshi de Silva", "38", "AR", 57, 65, 73, True),
    (452, "Aryan Pandey", "38", "AR", 57, 65, 73, True),
    (453, "Ashwanth Valthapa", "38", "AR", 57, 65, 73, True),
    (454, "Harsh Tyagi", "38", "AR", 54, 72, 75, False),
    (455, "Luckyraj Vaghela", "38", "AR", 57, 65, 73, True),
    (456, "Mopada Ravikiran", "38", "AR", 57, 65, 73, True),
    (457, "Rohit Kumar", "38", "AR", 57, 65, 73, True),
    (458, "Yash Rathod", "38", "AR", 76, 15, 77, False),
    (459, "Ankit Dabas", "39", "AR", 57, 65, 73, True),
    (460, "Irfan ul-Haq", "39", "AR", 57, 65, 73, True),
    (461, "Jitender Pal", "39", "AR", 57, 65, 73, True),
    (462, "Jonty Sidhu", "39", "AR", 72, 52, 76, False),
    (463, "Pavan Shankar", "39", "AR", 57, 65, 73, True),
    (464, "Rohan Rana", "39", "AR", 57, 65, 73, True),
    (465, "Siddhant Bansal", "39", "AR", 57, 65, 73, True),
    (466, "Sumit Sharma", "39", "AR", 57, 65, 73, True),
]

# ---------------------------------------------------------------------------
# PDF 2: SIM IPL 2027 — All 10 Squads after Trade Window (EXACT)
# Format per player: (name, role, overseas, status, bat, bowl, field, price_cr_or_None)
# ---------------------------------------------------------------------------
FRANCHISES_META = [
    {
        "code": "CSK", "name": "Chennai Super Kings", "owner": "Happy BE & Takshil",
        "primaryColor": "#F9CD05", "secondaryColor": "#004BA0", "accentColor": "#FFE066",
        "homeVenue": "M. A. Chidambaram Stadium, Chennai", "defaultPitch": "Dry",
        "expectedSquad": 25, "expectedOverseas": 8,
        "purseLeftCr": None, "spentCr": None, "purseDisplay": "—", "spentDisplay": "—",
        "defaultTemp": 32, "defaultHumidity": 74, "defaultWind": 14, "defaultCloud": 25, "defaultDew": 0.45,
    },
    {
        "code": "MI", "name": "Mumbai Indians", "owner": "Tanay & Rudra",
        "primaryColor": "#004BA0", "secondaryColor": "#D1AB3E", "accentColor": "#3B82F6",
        "homeVenue": "Wankhede Stadium, Mumbai", "defaultPitch": "Flat",
        "expectedSquad": 25, "expectedOverseas": 8,
        "purseLeftCr": 0.10, "spentCr": 140.30, "purseDisplay": "Rs 0.10 Cr", "spentDisplay": "Rs 140.30 Cr",
        "defaultTemp": 30, "defaultHumidity": 78, "defaultWind": 18, "defaultCloud": 30, "defaultDew": 0.65,
    },
    {
        "code": "RCB", "name": "Royal Challengers Bengaluru", "owner": "Hawks & Zoro",
        "primaryColor": "#EC1C24", "secondaryColor": "#111827", "accentColor": "#EF4444",
        "homeVenue": "M. Chinnaswamy Stadium, Bengaluru", "defaultPitch": "Flat",
        "expectedSquad": 20, "expectedOverseas": 8,
        "purseLeftCr": 0.15, "spentCr": 126.45, "purseDisplay": "Rs 0.15 Cr", "spentDisplay": "Rs 126.45 Cr",
        "defaultTemp": 25, "defaultHumidity": 58, "defaultWind": 12, "defaultCloud": 45, "defaultDew": 0.40,
    },
    {
        "code": "KKR", "name": "Kolkata Knight Riders", "owner": "John Martin",
        "primaryColor": "#3A225D", "secondaryColor": "#D4AF37", "accentColor": "#A855F7",
        "homeVenue": "Eden Gardens, Kolkata", "defaultPitch": "Green",
        "expectedSquad": 19, "expectedOverseas": 8,
        "purseLeftCr": 0.15, "spentCr": 132.35, "purseDisplay": "Rs 0.15 Cr", "spentDisplay": "Rs 132.35 Cr",
        "defaultTemp": 31, "defaultHumidity": 76, "defaultWind": 15, "defaultCloud": 40, "defaultDew": 0.70,
    },
    {
        "code": "SRH", "name": "Sunrisers Hyderabad", "owner": "Utsav & Som",
        "primaryColor": "#F76B1C", "secondaryColor": "#111827", "accentColor": "#FB923C",
        "homeVenue": "Rajiv Gandhi Intl. Stadium, Hyderabad", "defaultPitch": "Hard Wicket",
        "expectedSquad": 22, "expectedOverseas": 7,
        "purseLeftCr": 0.20, "spentCr": 129.80, "purseDisplay": "Rs 0.20 Cr", "spentDisplay": "Rs 129.80 Cr",
        "defaultTemp": 33, "defaultHumidity": 48, "defaultWind": 11, "defaultCloud": 20, "defaultDew": 0.35,
    },
    {
        "code": "RR", "name": "Rajasthan Royals", "owner": "RoWayne",
        "primaryColor": "#EA1A85", "secondaryColor": "#074EA2", "accentColor": "#F472B6",
        "homeVenue": "Sawai Mansingh Stadium, Jaipur", "defaultPitch": "Hard Wicket",
        "expectedSquad": 25, "expectedOverseas": 8,
        "purseLeftCr": 11.90, "spentCr": 105.90, "purseDisplay": "Rs 11.90 Cr", "spentDisplay": "Rs 105.90 Cr",
        "defaultTemp": 34, "defaultHumidity": 36, "defaultWind": 14, "defaultCloud": 15, "defaultDew": 0.30,
    },
    {
        "code": "DC", "name": "Delhi Capitals", "owner": "Adarsh & Blue Maveric",
        "primaryColor": "#17479E", "secondaryColor": "#D71920", "accentColor": "#60A5FA",
        "homeVenue": "Arun Jaitley Stadium, Delhi", "defaultPitch": "Dry",
        "expectedSquad": 25, "expectedOverseas": 7,
        "purseLeftCr": 0.70, "spentCr": 129.30, "purseDisplay": "Rs 0.70 Cr", "spentDisplay": "Rs 129.30 Cr",
        "defaultTemp": 33, "defaultHumidity": 42, "defaultWind": 12, "defaultCloud": 20, "defaultDew": 0.50,
    },
    {
        "code": "PBKS", "name": "Punjab Kings", "owner": "Rooh ki Aadat & Heisenberg",
        "primaryColor": "#DD1F2D", "secondaryColor": "#D7D8DA", "accentColor": "#F87171",
        "homeVenue": "Maharaja Yadavindra Singh Stadium, Mullanpur", "defaultPitch": "Green",
        "expectedSquad": 20, "expectedOverseas": 7,
        "purseLeftCr": 0.50, "spentCr": 125.75, "purseDisplay": "Rs 0.50 Cr", "spentDisplay": "Rs 125.75 Cr",
        "defaultTemp": 29, "defaultHumidity": 50, "defaultWind": 13, "defaultCloud": 28, "defaultDew": 0.55,
    },
    {
        "code": "GT", "name": "Gujarat Titans", "owner": "Veer",
        "primaryColor": "#1B2133", "secondaryColor": "#B89D5F", "accentColor": "#E2C275",
        "homeVenue": "Narendra Modi Stadium, Ahmedabad", "defaultPitch": "Hard Wicket",
        "expectedSquad": 24, "expectedOverseas": 8,
        "purseLeftCr": 3.40, "spentCr": 129.10, "purseDisplay": "Rs 3.40 Cr", "spentDisplay": "Rs 129.10 Cr",
        "defaultTemp": 35, "defaultHumidity": 40, "defaultWind": 16, "defaultCloud": 15, "defaultDew": 0.50,
    },
    {
        "code": "LSG", "name": "Lucknow Super Giants", "owner": "Dubbu",
        "primaryColor": "#0057E2", "secondaryColor": "#F36F21", "accentColor": "#38BDF8",
        "homeVenue": "BRSABV Ekana Cricket Stadium, Lucknow", "defaultPitch": "Dry",
        "expectedSquad": 19, "expectedOverseas": 8,
        "purseLeftCr": 0.00, "spentCr": 133.95, "purseDisplay": "Rs 0.00 Cr", "spentDisplay": "Rs 133.95 Cr",
        "defaultTemp": 32, "defaultHumidity": 46, "defaultWind": 10, "defaultCloud": 22, "defaultDew": 0.45,
    },
]

PDF2_SQUADS = {
    "CSK": [
        # Wicketkeepers (4)
        ("Sanju Samson", "WK", False, "RET", 90, 5, 88, 16.00),
        ("Rahmanullah Gurbaz", "WK", True, "NEW", 84, 5, 83, None),
        ("Ravi Singh", "WK", False, "NEW", 80, 5, 74, None),
        ("Tejasvi Singh", "WK", False, "NEW", 80, 5, 74, None),
        # Batters (5)
        ("Travis Head", "BAT", True, "SQUAD", 88, 45, 85, 8.50),
        ("Rahul Tripathi", "BAT", False, "NEW", 83, 10, 82, None),
        ("Vihaan Malhotra", "BAT", False, "NEW", 78, 15, 72, None),
        ("Uday Saharan", "BAT", False, "NEW", 78, 15, 72, None),
        ("Shubham Khajuria", "BAT", False, "NEW", 77, 20, 77, None),
        # All-rounders (8)
        ("Paul Walter", "AR", True, "NEW", 85, 75, 80, None),
        ("Liam Livingstone", "AR", True, "NEW", 83, 70, 85, None),
        ("Shivang Kumar", "AR", False, "NEW", 45, 83, 74, None),
        ("Rahul Tewatia", "AR", False, "NEW", 83, 40, 79, None),
        ("Deepak Hooda", "AR", False, "NEW", 82, 55, 77, None),
        ("Roston Chase", "AR", True, "NEW", 78, 78, 81, None),
        ("Kanishk Chouhan", "AR", False, "NEW", 75, 78, 74, None),
        ("Nishant Sindhu", "AR", False, "NEW", 78, 67, 76, None),
        # Bowlers (8)
        ("Pat Cummins", "BOWL", True, "SQUAD", 59, 88, 83, 19.50),
        ("Noor Ahmad", "BOWL", True, "RET", 18, 88, 76, 14.00),
        ("Lockie Ferguson", "BOWL", True, "NEW", 20, 85, 77, None),
        ("Shivam Mavi", "BOWL", False, "NEW", 70, 82, 76, None),
        ("Jaydev Unadkat", "BOWL", False, "NEW", 35, 82, 74, None),
        ("Akash Singh", "BOWL", False, "NEW", 15, 82, 72, None),
        ("M Siddharth", "BOWL", False, "NEW", 20, 81, 74, None),
        ("Mayank Markande", "BOWL", False, "NEW", 20, 80, 75, None),
    ],
    "MI": [
        # Wicketkeepers (2)
        ("Josh Inglis", "WK", True, "SQUAD", 88, 5, 87, 10.25),
        ("Shai Hope", "WK", True, "TRADED", 85, 5, 85, 2.20),
        # Batters (6)
        ("Rajat Patidar", "BAT", False, "TRADED", 90, 15, 83, 17.00),
        ("Sai Sudharsan", "BAT", False, "SQUAD", 91, 10, 82, 15.00),
        ("Ashutosh Sharma", "BAT", False, "SQUAD", 85, 10, 77, 4.80),
        ("Anmolpreet Singh", "BAT", False, "SQUAD", 80, 15, 77, 1.40),
        ("Sahil Parakh", "BAT", False, "SQUAD", 81, 15, 72, 0.50),
        ("Smaran Ravichandran", "BAT", False, "SQUAD", 80, 15, 78, 0.50),
        # All-rounders (7)
        ("Donovan Ferreira", "AR", True, "SQUAD", 87, 77, 87, 14.50),
        ("Anshul Kamboj", "AR", False, "SQUAD", 30, 84, 73, 7.50),
        ("Mitchell Santner", "AR", True, "SQUAD", 75, 86, 88, 5.75),
        ("Nitish Kumar Reddy", "AR", False, "SQUAD", 84, 78, 83, 5.25),
        ("Mitchell Owen", "AR", True, "SQUAD", 84, 65, 82, 4.00),
        ("Wanindu Hasaranga", "AR", True, "SQUAD", 69, 85, 85, 2.00),
        ("Yudhvir Singh Charak", "AR", False, "SQUAD", 48, 76, 76, 0.30),
        # Bowlers (10)
        ("Jasprit Bumrah", "BOWL", False, "RET", 12, 94, 72, 16.00),
        ("Arshdeep Singh", "BOWL", False, "RET", 15, 90, 77, 14.00),
        ("Avesh Khan", "BOWL", False, "SQUAD", 15, 85, 74, 5.25),
        ("Sakib Hussain", "BOWL", False, "SQUAD", 15, 84, 73, 5.25),
        ("Xavier Bartlett", "BOWL", True, "TRADED", 42, 83, 80, 3.20),
        ("Matt Henry", "BOWL", True, "SQUAD", 32, 84, 78, 2.20),
        ("Akash Deep", "BOWL", False, "SQUAD", 25, 83, 75, 1.60),
        ("Brijesh Sharma", "BOWL", False, "SQUAD", 15, 84, 73, 1.20),
        ("Mukesh Choudhary", "BOWL", False, "SQUAD", 15, 80, 70, 0.35),
        ("Auqib Nabi", "BOWL", False, "SQUAD", 70, 82, 72, 0.30),
    ],
    "RCB": [
        # Wicketkeepers (2)
        ("Phil Salt", "WK", True, "SQUAD", 87, 5, 87, 8.00),
        ("Urvil Patel", "WK", False, "TRADED", 84, 5, 77, 3.80),
        # Batters (5)
        ("Virat Kohli", "BAT", False, "RET", 93, 15, 87, 16.00),
        ("Tilak Varma", "BAT", False, "SQUAD", 89, 45, 86, 13.75),
        ("Harry Brook", "BAT", True, "SQUAD", 89, 15, 88, 11.00),
        ("Sherfane Rutherford", "BAT", True, "SQUAD", 85, 20, 81, 1.80),
        ("Akshat Raghuwanshi", "BAT", False, "SQUAD", 78, 20, 73, 0.30),
        # All-rounders (6)
        ("Ravindra Jadeja", "AR", False, "SQUAD", 79, 85, 97, 12.75),
        ("Sam Curran", "AR", True, "SQUAD", 78, 85, 85, 9.75),
        ("Shivam Dube", "AR", False, "TRADED", 85, 60, 75, 6.25),
        ("Romario Shepherd", "AR", True, "SQUAD", 83, 80, 84, 3.40),
        ("Shardul Thakur", "AR", False, "SQUAD", 70, 83, 78, 2.60),
        ("Rachin Ravindra", "AR", True, "SQUAD", 84, 66, 83, 2.00),
        # Bowlers (7)
        ("Bhuvneshwar Kumar", "BOWL", False, "RET", 25, 92, 75, 14.00),
        ("Kartik Tyagi", "BOWL", False, "SQUAD", 15, 85, 75, 6.25),
        ("Suyash Sharma", "BOWL", False, "SQUAD", 15, 84, 76, 4.80),
        ("Yash Raj Punja", "BOWL", False, "SQUAD", 20, 83, 71, 4.40),
        ("Trent Boult", "BOWL", True, "TRADED", 15, 86, 78, 4.00),
        ("Dushmantha Chameera", "BOWL", True, "SQUAD", 15, 83, 75, 1.00),
        ("Vicky Ostwal", "BOWL", False, "SQUAD", 60, 80, 74, 0.60),
    ],
    "KKR": [
        # Wicketkeepers (3)
        ("Rishabh Pant", "WK", False, "TRADED", 86, 5, 87, 8.75),
        ("Dhruv Jurel", "WK", False, "SQUAD", 86, 5, 87, 7.00),
        ("Quinton de Kock", "WK", True, "SQUAD", 85, 5, 88, 2.20),
        # Batters (3)
        ("Devdutt Padikkal", "BAT", False, "SQUAD", 87, 10, 80, 8.50),
        ("Tristan Stubbs", "BAT", True, "SQUAD", 85, 30, 90, 5.75),
        ("Pathum Nissanka", "BAT", True, "TRADED", 86, 10, 83, 4.00),
        # All-rounders (6)
        ("Sunil Narine", "AR", True, "RET", 78, 92, 75, 16.00),
        ("Venkatesh Iyer", "AR", False, "SQUAD", 86, 55, 81, 9.75),
        ("Suryansh Shedge", "AR", False, "SQUAD", 84, 70, 77, 5.50),
        ("Jason Holder", "AR", True, "SQUAD", 70, 85, 81, 5.25),
        ("Nehal Wadhera", "AR", False, "TRADED", 84, 35, 80, 2.80),
        ("Harsh Dubey", "AR", False, "SQUAD", 60, 84, 77, 1.50),
        # Bowlers (7)
        ("Josh Hazlewood", "BOWL", True, "SQUAD", 15, 93, 78, 24.00),
        ("Varun Chakaravarthy", "BOWL", False, "RET", 15, 88, 76, 14.00),
        ("Khaleel Ahmed", "BOWL", False, "SQUAD", 15, 86, 74, 7.75),
        ("Fazalhaq Farooqi", "BOWL", True, "SQUAD", 10, 86, 74, 3.20),
        ("Harshal Patel", "BOWL", False, "TRADED", 36, 84, 75, 2.20),
        ("Zeeshan Ansari", "BOWL", False, "SQUAD", 20, 83, 72, 2.20),
        ("Maheesh Theekshana", "BOWL", True, "SQUAD", 25, 85, 76, 2.00),
    ],
    "SRH": [
        # Wicketkeepers (4)
        ("Heinrich Klaasen", "WK", True, "RET", 93, 5, 87, 16.00),
        ("Prabhsimran Singh", "WK", False, "SQUAD", 89, 5, 83, 16.00),
        ("Abishek Porel", "WK", False, "SQUAD", 83, 5, 83, 1.40),
        ("Kusal Mendis", "WK", True, "SQUAD", 84, 5, 85, 1.00),
        # Batters (5)
        ("Ruturaj Gaikwad", "BAT", False, "SQUAD", 86, 12, 82, 7.50),
        ("Aiden Markram", "BAT", True, "SQUAD", 84, 60, 89, 2.40),
        ("Dewald Brevis", "BAT", True, "SQUAD", 85, 35, 85, 1.90),
        ("Sarfaraz Khan", "BAT", False, "SQUAD", 83, 10, 73, 1.40),
        ("Shubham Dubey", "BAT", False, "SQUAD", 81, 10, 76, 1.20),
        # All-rounders (6)
        ("Abhishek Sharma", "AR", False, "RET", 93, 64, 81, 14.00),
        ("Marco Jansen", "AR", True, "SQUAD", 74, 86, 82, 11.00),
        ("Krunal Pandya", "AR", False, "SQUAD", 73, 87, 85, 10.75),
        ("Marcus Stoinis", "AR", True, "SQUAD", 86, 70, 85, 9.75),
        ("Prashant Veer", "AR", False, "SQUAD", 75, 80, 76, 1.90),
        ("Karan Lal", "AR", False, "SQUAD", 78, 75, 73, 0.30),
        # Bowlers (7)
        ("Prasidh Krishna", "BOWL", False, "SQUAD", 12, 87, 75, 12.75),
        ("Yuzvendra Chahal", "BOWL", False, "SQUAD", 12, 89, 76, 11.25),
        ("Vijaykumar Vyshak", "BOWL", False, "SQUAD", 30, 84, 76, 3.60),
        ("Adam Zampa", "BOWL", True, "SQUAD", 22, 85, 76, 2.20),
        ("Gurnoor Brar", "BOWL", False, "SQUAD", 20, 83, 73, 1.60),
        ("Ashok Sharma", "BOWL", False, "SQUAD", 15, 83, 73, 1.30),
        ("Praful Hinge", "BOWL", False, "SQUAD", 15, 82, 72, 0.60),
    ],
    "RR": [
        # Wicketkeepers (3)
        ("Nicholas Pooran", "WK", True, "TRADED", 90, 5, 86, 7.00),
        ("Mukul Choudhary", "WK", False, "SQUAD", 80, 5, 75, 0.85),
        ("Kumar Kushagra", "WK", False, "SQUAD", 78, 5, 76, 0.50),
        # Batters (4)
        ("Vaibhav Sooryavanshi", "BAT", False, "RET", 93, 15, 73, 16.00),
        ("Yashasvi Jaiswal", "BAT", False, "RET", 89, 15, 85, 14.00),
        ("Abdul Samad", "BAT", False, "TRADED", 82, 20, 77, 1.00),
        ("Manan Vohra", "BAT", False, "SQUAD", 73, 10, 76, 0.50),
        # All-rounders (8)
        ("Corbin Bosch", "AR", True, "SQUAD", 75, 84, 78, 9.00),
        ("Washington Sundar", "AR", False, "SQUAD", 74, 84, 82, 7.25),
        ("Jacob Bethell", "AR", True, "SQUAD", 84, 68, 89, 6.00),
        ("Jamie Overton", "AR", True, "SQUAD", 66, 85, 78, 4.20),
        ("Ramandeep Singh", "AR", False, "SQUAD", 83, 60, 89, 3.60),
        ("Ben Stokes", "AR", True, "SQUAD", 82, 78, 83, 3.20),
        ("Glenn Phillips", "AR", True, "SQUAD", 82, 65, 98, 2.00),
        ("Arshad Khan", "AR", False, "SQUAD", 60, 81, 74, 1.50),
        # Bowlers (10)
        ("Jacob Duffy", "BOWL", True, "SQUAD", 15, 84, 75, 7.00),
        ("Ravi Bishnoi", "BOWL", False, "SQUAD", 25, 86, 85, 6.75),
        ("Mohammed Shami", "BOWL", False, "SQUAD", 20, 85, 72, 5.50),
        ("Nandre Burger", "BOWL", True, "SQUAD", 15, 84, 76, 4.20),
        ("Sandeep Sharma", "BOWL", False, "SQUAD", 15, 84, 75, 1.90),
        ("Rahul Chahar", "BOWL", False, "SQUAD", 25, 80, 73, 1.50),
        ("Simarjeet Singh", "BOWL", False, "SQUAD", 15, 81, 75, 0.75),
        ("Chetan Sakariya", "BOWL", False, "SQUAD", 15, 77, 74, 0.75),
        ("Arjun Tendulkar", "BOWL", False, "SQUAD", 35, 70, 74, 0.55),
        ("M Nidheesh", "BOWL", False, "SQUAD", 18, 67, 72, 0.40),
    ],
    "DC": [
        # Wicketkeepers (2)
        ("KL Rahul", "WK", False, "RET", 91, 5, 88, 16.00),
        ("Lhuan-dre Pretorius", "WK", True, "SQUAD", 85, 10, 81, 1.70),
        # Batters (6)
        ("Aniket Verma", "BAT", False, "SQUAD", 83, 15, 77, 4.60),
        ("Sameer Rizvi", "BAT", False, "SQUAD", 82, 25, 76, 4.60),
        ("Ayush Mhatre", "BAT", False, "SQUAD", 85, 25, 75, 3.40),
        ("Yash Dhull", "BAT", False, "SQUAD", 78, 15, 76, 2.00),
        ("Atharva Taide", "BAT", False, "SQUAD", 74, 30, 77, 1.80),
        ("Karun Nair", "BAT", False, "SQUAD", 83, 15, 77, 1.30),
        # All-rounders (7)
        ("Axar Patel", "AR", False, "RET", 80, 86, 88, 14.00),
        ("Will Jacks", "AR", True, "SQUAD", 86, 77, 85, 12.00),
        ("Cameron Green", "AR", True, "SQUAD", 84, 78, 88, 8.50),
        ("Riyan Parag", "AR", False, "SQUAD", 86, 60, 87, 7.50),
        ("Azmatullah Omarzai", "AR", True, "SQUAD", 76, 85, 82, 7.00),
        ("Anukul Roy", "AR", False, "SQUAD", 70, 83, 78, 4.80),
        ("Vipraj Nigam", "AR", False, "SQUAD", 65, 82, 77, 1.40),
        # Bowlers (10)
        ("Mohammed Siraj", "BOWL", False, "SQUAD", 15, 87, 76, 10.00),
        ("Lungi Ngidi", "BOWL", True, "SQUAD", 15, 86, 74, 8.50),
        ("Matheesha Pathirana", "BOWL", True, "SQUAD", 10, 86, 73, 5.00),
        ("Vaibhav Arora", "BOWL", False, "SQUAD", 15, 84, 75, 4.00),
        ("Mayank Yadav", "BOWL", False, "SQUAD", 10, 84, 74, 3.00),
        ("Digvesh Rathi", "BOWL", False, "SQUAD", 15, 84, 75, 3.00),
        ("Gerald Coetzee", "BOWL", True, "SQUAD", 65, 83, 80, 2.20),
        ("Ashwani Kumar", "BOWL", False, "SQUAD", 15, 81, 73, 1.50),
        ("Shreyas Gopal", "BOWL", False, "SQUAD", 48, 80, 73, 0.75),
        ("Kumar Kartikeya", "BOWL", False, "SQUAD", 20, 78, 74, 0.75),
    ],
    "PBKS": [
        # Wicketkeepers (3)
        ("Jos Buttler", "WK", True, "TRADED", 91, 5, 88, 14.00),
        ("Salil Arora", "WK", False, "SQUAD", 82, 5, 75, 4.60),
        ("Tim Seifert", "WK", True, "SQUAD", 84, 5, 85, 1.30),
        # Batters (6)
        ("Shreyas Iyer", "BAT", False, "RET", 90, 15, 86, 16.00),
        ("Rohit Sharma", "BAT", False, "TRADED", 87, 10, 76, 8.75),
        ("Shimron Hetmyer", "BAT", True, "SQUAD", 86, 5, 84, 5.00),
        ("Nitish Rana", "BAT", False, "SQUAD", 84, 55, 80, 3.20),
        ("Ayush Badoni", "BAT", False, "SQUAD", 84, 50, 83, 2.00),
        ("Manish Pandey", "BAT", False, "SQUAD", 83, 10, 88, 1.10),
        # All-rounders (5)
        ("Hardik Pandya", "AR", False, "RET", 86, 84, 88, 14.00),
        ("Rashid Khan", "AR", True, "SQUAD", 64, 90, 85, 13.50),
        ("Madhav Tiwari", "AR", False, "SQUAD", 78, 81, 72, 5.25),
        ("Harpreet Brar", "AR", False, "SQUAD", 60, 84, 79, 1.30),
        ("Jack Edwards", "AR", True, "SQUAD", 70, 80, 78, 1.00),
        # Bowlers (6)
        ("Jofra Archer", "BOWL", True, "SQUAD", 38, 93, 82, 18.50),
        ("Mohsin Khan", "BOWL", False, "SQUAD", 20, 85, 73, 5.75),
        ("Yash Dayal", "BOWL", False, "TRADED", 15, 85, 75, 4.80),
        ("Tushar Deshpande", "BOWL", False, "TRADED", 15, 84, 74, 3.00),
        ("Blessing Muzarabani", "BOWL", True, "SQUAD", 15, 83, 77, 1.50),
        ("Ishant Sharma", "BOWL", False, "SQUAD", 15, 83, 70, 1.20),
    ],
    "GT": [
        # Wicketkeepers (4)
        ("Ishan Kishan", "WK", False, "SQUAD", 91, 5, 86, 17.00),
        ("Jitesh Sharma", "WK", False, "SQUAD", 86, 5, 88, 9.50),
        ("Kartik Sharma", "WK", False, "SQUAD", 82, 5, 73, 3.80),
        ("Tom Banton", "WK", True, "SQUAD", 83, 5, 81, 1.50),
        # Batters (7)
        ("Shubman Gill", "BAT", False, "RET", 93, 12, 85, 16.00),
        ("Tim David", "BAT", True, "SQUAD", 88, 20, 83, 9.75),
        ("Finn Allen", "BAT", True, "SQUAD", 87, 5, 80, 6.25),
        ("David Miller", "BAT", True, "SQUAD", 86, 5, 85, 6.25),
        ("Shahrukh Khan", "BAT", False, "SQUAD", 83, 45, 80, 2.40),
        ("Prithvi Shaw", "BAT", False, "SQUAD", 82, 10, 70, 0.75),
        ("Mahipal Lomror", "BAT", False, "SQUAD", 75, 60, 77, 0.75),
        # All-rounders (2)
        ("Naman Dhir", "AR", False, "SQUAD", 85, 55, 82, 6.75),
        ("Cooper Connolly", "AR", True, "TRADED", 85, 70, 83, 6.50),
        # Bowlers (11)
        ("Kagiso Rabada", "BOWL", True, "RET", 30, 92, 78, 14.00),
        ("Prince Yadav", "BOWL", False, "SQUAD", 18, 86, 75, 12.50),
        ("Eshan Malinga", "BOWL", True, "SQUAD", 15, 85, 74, 3.00),
        ("Manav Suthar", "BOWL", False, "SQUAD", 42, 84, 75, 3.00),
        ("R Sai Kishore", "BOWL", False, "SQUAD", 35, 85, 78, 2.80),
        ("T Natarajan", "BOWL", False, "SQUAD", 10, 84, 73, 2.20),
        ("Mukesh Kumar", "BOWL", False, "SQUAD", 12, 84, 71, 2.00),
        ("Yash Thakur", "BOWL", False, "SQUAD", 25, 82, 74, 0.85),
        ("Mahli Beardman", "BOWL", True, "SQUAD", 15, 83, 74, 0.75),
        ("Raj Limbani", "BOWL", False, "SQUAD", 20, 73, 74, 0.50),
        ("Saurabh Dubey", "BOWL", False, "SQUAD", 15, 78, 72, 0.30),
    ],
    "LSG": [
        # Wicketkeepers (2)
        ("Ryan Rickelton", "WK", True, "TRADED", 86, 5, 84, 5.25),
        ("Jonny Bairstow", "WK", True, "SQUAD", 81, 5, 83, 2.00),
        # Batters (6)
        ("Suryakumar Yadav", "BAT", False, "SQUAD", 90, 10, 89, 14.00),
        ("Priyansh Arya", "BAT", False, "TRADED", 89, 15, 80, 12.75),
        ("Rinku Singh", "BAT", False, "SQUAD", 86, 10, 88, 8.25),
        ("Shashank Singh", "BAT", False, "SQUAD", 85, 60, 83, 5.25),
        ("Angkrish Raghuvanshi", "BAT", False, "SQUAD", 84, 20, 80, 2.40),
        ("Rovman Powell", "BAT", True, "SQUAD", 84, 25, 81, 1.50),
        # All-rounders (4)
        ("Mitchell Marsh", "AR", True, "RET", 92, 48, 80, 16.00),
        ("Shahbaz Ahmed", "AR", False, "SQUAD", 74, 83, 79, 6.25),
        ("Michael Bracewell", "AR", True, "SQUAD", 78, 81, 84, 2.20),
        ("Ajay Mandal", "AR", False, "SQUAD", 52, 72, 75, 0.30),
        # Bowlers (7)
        ("Kuldeep Yadav", "BOWL", False, "RET", 20, 89, 77, 14.00),
        ("Mitchell Starc", "BOWL", True, "TRADED", 38, 90, 79, 13.50),
        ("Rasikh Salam Dar", "BOWL", False, "SQUAD", 70, 86, 75, 10.75),
        ("Harshit Rana", "BOWL", False, "SQUAD", 70, 86, 79, 8.00),
        ("Nathan Ellis", "BOWL", True, "SQUAD", 20, 86, 78, 5.75),
        ("Deepak Chahar", "BOWL", False, "SQUAD", 60, 84, 76, 3.80),
        ("Akeal Hosein", "BOWL", True, "SQUAD", 45, 86, 78, 2.00),
    ],
}

# Explicit alias mapping: PDF 2 name -> PDF 1 name (same real-world player)
PDF2_TO_PDF1_ALIASES = {
    "Tejasvi Singh": "Tejasvi Dahiya",
    "M Siddharth": "Manimaran Siddharth",
    "Yudhvir Singh Charak": "Yudhvir Singh",
    "Auqib Nabi": "Auqib Dar",
    "Vijaykumar Vyshak": "Vyshak Vijaykumar",
    "Gurnoor Brar": "Gurnoor Singh Brar",
    "Arshad Khan": "Mohd. Arshad Khan",
    "Mohammed Siraj": "Mohammad Siraj",
    "Lungi Ngidi": "Lungisani Ngidi",
    "R Sai Kishore": "R. Sai Kishore",
    "T Natarajan": "T. Natarajan",
    "Rasikh Salam Dar": "Rasikh Dar",
}

# Known overseas players in PDF 1 shortlist (for players NOT in PDF 2)
KNOWN_OVERSEAS_PDF1 = {
    "Bevon Jacobs", "Daryl Mitchell", "Jake Fraser-McGurk", "Pathum Nissanka",
    "Shimron Hetmyer", "Sineth Jayawardena", "Ben Stokes", "Dian Forrester",
    "Duan Jansen", "Nathan Smith", "Rachin Ravindra", "Shamar Springer",
    "Wanindu Hasaranga", "Connor Esterhuizen", "Kusal Mendis", "Shai Hope",
    "Anrich Nortje", "Matheesha Pathirana", "Trent Boult", "Allah Mohammad Ghazanfar",
    "Arab Gul", "Maheesh Theekshana", "Mujeeb Ur Rahman", "Dan Lawrence",
    "James Coles", "Keemo Paul", "Michael Bracewell", "Tom Curran",
    "Wiaan Mulder", "Will Sutherland", "Mahli Beardman", "Riley Meredith",
    "Shamar Joseph", "Sonny Baker", "Spencer Johnson", "Andries Gous",
    "Daniel Sams", "David Wiese", "Matthew Forde", "Mohammad Nabi",
    "Nqobani Mokoena", "Roston Chase", "Adam Milne", "Blessing Muzarabani",
    "Dilshan Madushanka", "Fazalhaq Farooqi", "Gerald Coetzee", "Ottneil Baartman",
    "Will O'Rourke", "Paul Walter", "Jakeem Pollard", "Tom Balkin",
    "Khairullah Nikmal", "Chris Green", "Dunith Wellalage", "Eathan Bosch",
    "Jason Smith", "Zak Foulkes", "Billy Stanlake", "Dushmantha Chameera",
    "Kwena Maphaka", "Lizaad Williams", "Matthew Fisher", "JJ Basson",
    "Blair Tickner", "Jayden Seales", "Matthew Potts", "Reece Topley",
    "Richard Gleeson", "Matthew de Villiers", "Jordan Thompson", "Gideon Peters",
    "Amshi de Silva", "Irfan ul-Haq",
}

# Bowling style classification (for realistic commentary & pitch interaction: PACE vs SPIN)
SPIN_PLAYERS = {
    "Tripurana Vijay", "Shivam Shukla", "Deepak Hooda",
    "Noor Ahmad", "Rahul Tewatia", "Roston Chase", "Kanishk Chouhan", "Nishant Sindhu",
    "M Siddharth", "Mayank Markande", "Manimaran Siddharth", "Shivang Kumar",
    "Mitchell Santner", "Wanindu Hasaranga", "Ravindra Jadeja", "Rachin Ravindra",
    "Suyash Sharma", "Yash Raj Punja", "Vicky Ostwal",
    "Sunil Narine", "Harsh Dubey", "Varun Chakaravarthy", "Zeeshan Ansari", "Maheesh Theekshana",
    "Aiden Markram", "Abhishek Sharma", "Krunal Pandya", "Prashant Veer", "Karan Lal",
    "Yuzvendra Chahal", "Adam Zampa",
    "Washington Sundar", "Jacob Bethell", "Glenn Phillips", "Ravi Bishnoi", "Rahul Chahar",
    "Axar Patel", "Will Jacks", "Riyan Parag", "Anukul Roy", "Vipraj Nigam",
    "Digvesh Rathi", "Shreyas Gopal", "Kumar Kartikeya",
    "Nitish Rana", "Ayush Badoni", "Rashid Khan", "Harpreet Brar",
    "Mahipal Lomror", "Cooper Connolly", "Manav Suthar", "R Sai Kishore",
    "Shahbaz Ahmed", "Michael Bracewell", "Ajay Mandal", "Kuldeep Yadav", "Akeal Hosein",
    "Allah Mohammad Ghazanfar", "Arab Gul", "Mujeeb Ur Rahman", "Mohammad Nabi",
    "Chris Green", "Dunith Wellalage", "Swapnil Singh", "Hrithik Shokeen", "Praveen Dubey",
    "Tanush Kotian", "Shubhang Hegde", "Harsh Tyagi", "Atharva Ankolekar", "Vignesh Puthur",
    "Prashant Solanki", "Jayant Yadav", "Nikhil Chaudhary", "Dan Lawrence", "James Coles",
    "Raghu Sharma", "Mohit Rathee", "Jhathavedh Subramanyan",
}

def infer_role_from_pdf1(row):
    no, name, team_set, cat, bat, bowl, field, prov = row
    if no >= 185:
        return cat  # BAT, AR, WK, BOWL
    # Section A has India/Overseas in category column; infer clean role from ratings
    if bowl <= 10 and field >= 72 and bat >= 68:
        # Check known WKs from Section A
        wks = {
            "Kartik Sharma", "Sanju Samson", "Urvil Patel", "KL Rahul", "Rishabh Pant",
            "Anuj Rawat", "Jos Buttler", "Kumar Kushagra", "Tom Banton", "Tim Seifert",
            "Josh Inglis", "Mukul Choudhary", "Nicholas Pooran", "Quinton de Kock",
            "Ryan Rickelton", "Prabhsimran Singh", "Vishnu Vinod", "Dhruv Jurel",
            "Lhuan-dre Pretorius", "Jitesh Sharma", "Jordan Cox", "Phil Salt",
            "Heinrich Klaasen", "Ishan Kishan", "Salil Arora",
        }
        if name in wks:
            return "WK"
    if bat >= 60 and bowl >= 55:
        return "AR"
    if bowl >= 67 and bat < 60:
        return "BOWL"
    if bowl >= 50 and bat < 60:
        return "AR"
    return "BAT"

def base_price_for_player(bat, bowl, field, section):
    peak = max(bat, bowl)
    if section == "A":
        return 2.0
    if peak >= 88:
        return 2.0
    if peak >= 82:
        return 1.5
    if peak >= 76:
        return 1.0
    if peak >= 70:
        return 0.5
    return 0.3

def main():
    assert len(PDF1_DATA) == 466, f"Expected 466 PDF1 players, got {len(PDF1_DATA)}"
    assert [r[0] for r in PDF1_DATA] == list(range(1, 467)), "PDF1 numbering is not contiguous 1..466"
    pdf1_names = [r[1] for r in PDF1_DATA]
    assert len(pdf1_names) == len(set(pdf1_names)), "Duplicate names in PDF1"

    # Verify PDF 2 exact counts vs Page 1 summary
    total_pdf2 = 0
    for f in FRANCHISES_META:
        code = f["code"]
        sq = PDF2_SQUADS[code]
        os_cnt = sum(1 for p in sq if p[2])
        assert len(sq) == f["expectedSquad"], f"{code}: expected {f['expectedSquad']} squad, got {len(sq)}"
        assert os_cnt == f["expectedOverseas"], f"{code}: expected {f['expectedOverseas']} OS, got {os_cnt}"
        total_pdf2 += len(sq)
        # Check spent total for teams with Spent listed
        if f["spentCr"] is not None:
            sum_price = round(sum(p[7] for p in sq if p[7] is not None), 2)
            assert abs(sum_price - f["spentCr"]) < 0.01, f"{code}: spent mismatch sum={sum_price} vs page1={f['spentCr']}"
    print(f"PDF 1 verified: {len(PDF1_DATA)} players (184 retained + 282 shortlist)")
    print(f"PDF 2 verified: {total_pdf2} squad players across 10 franchises (all counts & spent sums match Page 1 EXACTLY!)")

    # Build lookup for PDF 1 by name
    pdf1_by_name = {r[1]: r for r in PDF1_DATA}
    # Build reverse mapping: PDF 1 name -> (team_code, pdf2_tuple)
    pdf2_by_pdf1_name = {}
    pdf2_only = []
    aliases_used = []
    rating_updates = []

    seen_pdf2_names = set()
    for team_code, sq in PDF2_SQUADS.items():
        for p in sq:
            name, role, overseas, status, bat, bowl, field, price = p
            assert name not in seen_pdf2_names, f"Duplicate player in PDF2: {name}"
            seen_pdf2_names.add(name)
            canonical_pdf1 = PDF2_TO_PDF1_ALIASES.get(name, name)
            if canonical_pdf1 in pdf1_by_name:
                if canonical_pdf1 != name:
                    aliases_used.append({"pdf2Name": name, "pdf1Name": canonical_pdf1, "team": team_code})
                pdf2_by_pdf1_name[canonical_pdf1] = (team_code, p)
                old = pdf1_by_name[canonical_pdf1]
                if (old[4], old[5], old[6]) != (bat, bowl, field):
                    rating_updates.append({
                        "pdf1No": old[0],
                        "name": name,
                        "pdf1Name": canonical_pdf1,
                        "team": team_code,
                        "old": {"bat": old[4], "bowl": old[5], "field": old[6]},
                        "new": {"bat": bat, "bowl": bowl, "field": field},
                    })
            else:
                pdf2_only.append((team_code, p))

    # Build auctionPool (exact 466 PDF 1 records preserved)
    auction_pool = []
    players = []
    next_id = 1
    for r in PDF1_DATA:
        no, name, team_set, cat, bat, bowl, field, prov = r
        section = "A" if no <= 184 else "B"
        orig_overseas = (cat == "Overseas") if section == "A" else (name in KNOWN_OVERSEAS_PDF1)
        orig_role = infer_role_from_pdf1(r)
        is_in_pdf2 = name in pdf2_by_pdf1_name
        pdf2_team, pdf2_tuple = pdf2_by_pdf1_name[name] if is_in_pdf2 else (None, None)

        pool_entry = {
            "pdf1No": no,
            "name": name,
            "section": section,
            "teamOrSet": team_set,
            "categoryOrRole": cat,
            "role": pdf2_tuple[1] if is_in_pdf2 else orig_role,
            "overseas": pdf2_tuple[2] if is_in_pdf2 else orig_overseas,
            "pdf1Bat": bat,
            "pdf1Bowl": bowl,
            "pdf1Field": field,
            "provisional": prov,
            "matchedPdf2": is_in_pdf2,
            "pdf2Team": pdf2_team,
            "pdf2Name": pdf2_tuple[0] if is_in_pdf2 else None,
            "basePriceCr": base_price_for_player(
                pdf2_tuple[4] if is_in_pdf2 else bat,
                pdf2_tuple[5] if is_in_pdf2 else bowl,
                pdf2_tuple[6] if is_in_pdf2 else field,
                section,
            ),
        }
        auction_pool.append(pool_entry)

        # Master player record (PDF 2 is authoritative if present!)
        final_name = pdf2_tuple[0] if is_in_pdf2 else name
        final_role = pdf2_tuple[1] if is_in_pdf2 else orig_role
        final_os = pdf2_tuple[2] if is_in_pdf2 else orig_overseas
        final_bat = pdf2_tuple[4] if is_in_pdf2 else bat
        final_bowl = pdf2_tuple[5] if is_in_pdf2 else bowl
        final_field = pdf2_tuple[6] if is_in_pdf2 else field
        final_status = pdf2_tuple[3] if is_in_pdf2 else ("POOL_RETAINED" if section == "A" else "POOL_SHORTLIST")
        final_price = pdf2_tuple[7] if is_in_pdf2 else None
        bowling_style = "SPIN" if (name in SPIN_PLAYERS or final_name in SPIN_PLAYERS) else "PACE"

        players.append({
            "id": next_id,
            "pdf1No": no,
            "name": final_name,
            "pdf1Name": name,
            "role": final_role,
            "overseas": final_os,
            "nationality": "Overseas" if final_os else "India",
            "bowlingStyle": bowling_style,
            "bat": final_bat,
            "bowl": final_bowl,
            "field": final_field,
            "origBat": bat,
            "origBowl": bowl,
            "origField": field,
            "provisional": prov,
            "source": "PDF1+PDF2" if is_in_pdf2 else "PDF1_ONLY",
            "teamCode": pdf2_team,
            "squadStatus": final_status,
            "priceCr": final_price,
            "basePriceCr": pool_entry["basePriceCr"],
            "auctionSet": None if section == "A" else int(team_set),
            "photoUrl": None,
        })
        next_id += 1

    # Add PDF 2-only players (not present in PDF 1) with exact PDF 2 ratings
    pdf2_only_report = []
    for team_code, p in pdf2_only:
        name, role, overseas, status, bat, bowl, field, price = p
        bowling_style = "SPIN" if name in SPIN_PLAYERS else "PACE"
        players.append({
            "id": next_id,
            "pdf1No": None,
            "name": name,
            "pdf1Name": None,
            "role": role,
            "overseas": overseas,
            "nationality": "Overseas" if overseas else "India",
            "bowlingStyle": bowling_style,
            "bat": bat,
            "bowl": bowl,
            "field": field,
            "origBat": bat,
            "origBowl": bowl,
            "origField": field,
            "provisional": False,
            "source": "PDF2_ONLY",
            "teamCode": team_code,
            "squadStatus": status,
            "priceCr": price,
            "basePriceCr": base_price_for_player(bat, bowl, field, "A"),
            "auctionSet": None,
            "photoUrl": None,
        })
        pdf2_only_report.append({"name": name, "team": team_code, "role": role, "overseas": overseas, "bat": bat, "bowl": bowl, "field": field, "priceCr": price})
        next_id += 1

    # Summary checks
    assigned = [p for p in players if p["teamCode"] is not None]
    assert len(assigned) == total_pdf2, f"Assigned mismatch: {len(assigned)} vs {total_pdf2}"
    assert len(auction_pool) == 466

    report = {
        "pdf1Total": len(PDF1_DATA),
        "pdf1Retained": 184,
        "pdf1Shortlist": 282,
        "pdf2Total": total_pdf2,
        "masterTotal": len(players),
        "matchedCount": len(pdf2_by_pdf1_name),
        "pdf2OnlyCount": len(pdf2_only),
        "pdf1OnlyCount": len(PDF1_DATA) - len(pdf2_by_pdf1_name),
        "ratingsUpdatedCount": len(rating_updates),
        "aliasesMapped": aliases_used,
        "pdf2OnlyPlayers": pdf2_only_report,
        "ratingUpdates": rating_updates,
    }

    seed = {
        "franchises": FRANCHISES_META,
        "auctionPool": auction_pool,
        "players": players,
        "reconciliationReport": report,
    }

    out_path = OUT_DIR / "seed_data.json"
    out_path.write_text(json.dumps(seed, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"\nWrote {out_path}")
    print(f"Master players: {len(players)} ({len(pdf2_by_pdf1_name)} matched PDF1+PDF2, {len(pdf2_only)} PDF2-only, {report['pdf1OnlyCount']} PDF1-only)")
    print(f"Ratings updated from PDF 2 authority: {len(rating_updates)}")
    print(f"Name aliases reconciled: {len(aliases_used)}")
    for p in pdf2_only_report:
        print(f"  PDF2-only: {p['name']} ({p['team']}, {p['role']}, OS={p['overseas']}, {p['bat']}/{p['bowl']}/{p['field']})")

if __name__ == "__main__":
    main()
