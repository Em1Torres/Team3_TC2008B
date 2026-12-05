**Description**

3D simulation of a city. Cars go through a city made up of streets, buildings snd traffic lights. They constantly track the best possible path to avoid traffic and ultimately stagnation. The backend is mainly in python using tools like Mesa and Flask. The frontend is Typescript and HTML, using WebGL to read the obj files and lload the actual models. 

The File Documentation has a video leading to an example of the simulation and a Report explaining the project in further detail

**Team members**

Emilio Torres Castillo

Guillermo Patricio Gonzalez Martinez

**Brief Overview**

Everything in the city is an agent, from the cars to the buildings. Their behaviour is modeled inside the agent.py file in the TrafficBackend directory. Cars sense which of their neighboring cells is a valid move, then generate the best possible path using the available options through A*. Finally if the move is possible they do so. 

Traffic Lights change color every set number of steps which can be modified inside the model.py file.

The system tracks the amount of cars generated, the amount of cars on screen, and the amount of cars that reach their destination.

**Requisites**

1. Copy the repository to your personal device
2. Download Docker if you haven't already

**Instructions**
1. Open Docker
2. Access the Directory Team3_TC2008B through the Command line Interface
3. Run: cd Project/
4. Run the command: docker compose up --build
5. Copy the following link: http://localhost:5173/
6. Paste it into your web browser

After this the project should be running on your localhost in port 5173