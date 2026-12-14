# Le Souk-Mercatino de Weihnachten

The goal is a ant colony like simulation of the day during a hackathon team event.

The simulation is about a christmas market with stalls and NPS visitors. We as players are the managers. All agents we are using throughout the day become employees on the market, we can manage indirectly by setting our priorities individually. Stalls spawn work depending on how many visitors are currently at the market. Our employees take care of the tasks. Tasks may include refilling stalls, cleaning, decorating, fixing stuff and so on.  

The centerpiece of the market is a giant christmas tree that is reflecting our day of work (commits, merges, ...). Employed agents gather experience. The longer an agent is in use, the more experienced they get with a task. Agent employees are spawned from somewhere. Depending on the management preferences the different types of workers are spawned. The spawn points gain experience with each employee agent and put out better workers over time.  

Agents are created via hooks (all players are using the same claude setup) and are removed once the agent has finished (how to deal with agents getting released mid-task? Finish task and release). Agents appear as snowmen (?). The emploee agents are generated pseudo-randomly using a seed sent with the request.

Over the day there will be a number of random events (everything is logged to make it replayable) and a set of pre-programmed and scheduled events.


Players earn some kind of currency which they can use to upgrade the market/stalls or buy accessories.

Stalls attract visitors. Visitors are more satisfied with a market that's well managed and in turn attract more visitors. Stalls spawn tasks and can have some kind of interactive element such as a mini-game. One stall, the fortune teller's tent, is led by la Befana's daughter. La Befana herself comes to the market when it opens and tells everyone to get their surprises (their secret briefs). Players can asks for hints on their brief. The hints are not very useful and kinda cryptic and come with a chance of new mandatory random feature creep. La Befana is hooked to a llm (Mistral).



## Elements
- Stalls
- Tasks
- Events
- NPCs
- Agents/Employees/Elfs
- Christmas tree
- Management pane
- Day sim
- Weather sim

