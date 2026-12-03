---
title: The Craft Still Lives
description: About the grief of losing one's craft and relearning how to do it.
published: 2026-12-03
draft: false
tags: [ AI, Career, Frontend ]
hero:
  src: ../../assets/articles/the-craft-still-lives/hero.webp
  alt: An craftsman working on a craft in a workshop.
  caption: Making souvenirs in Djerbahood, Tunisia.
  credit: Photo by Hasan Mrad on Unsplash
  source: https://unsplash.com/photos/an-elderly-man-working-on-a-craft-in-a-workshop-a3RBL3A-ueg
---

Computers were never a huge part of my life in high school. I had one at home and used it to play games and burn the occasional CD, but that was about it. It was only in my first semester at university, back in 2006, that I was introduced to programming with Turbo C. It was painful and hard to understand, and I loved it. Not the language, the concept of programming. Creating something out of thin air just by typing on a keyboard felt like magic to me.

From Turbo C I went to C++ and object-oriented programming, which I loved even more. The abstractions made so much sense that I felt I actually understood what was going on (I didn't but the sensation was great). Then Java opened the world of GUIs, and Java ME the world of mobile. It was a world of endless possibilities, and I started doing the thing I had dreamed of since I was a kid: being an inventor. As a kid I wanted to make physical things; now I wanted to build digital stuff.

I spent a lot of time perfecting the craft, because yes, for me building software IS a craft. I never considered myself a great programmer, yet I always strived for excellence. I kept trying to make the code more readable and more reusable, to create the perfect component for every use case, to abstract here and there (but not [too much](https://sandimetz.com/blog/2016/1/20/the-wrong-abstraction)). I would find myself going back to code I wrote a month before, think "man, that's ugly" and then change it so it was better, and so the days went. I genuinely enjoyed it, and more often than not I would get into a flow state just writing (or rewriting) code to fix something or solve a problem.

As my career, and the field in general, evolved, I started to care about more pieces of the craft: UI, UX, animations, performance and more importantly **product**. Every new role pushed me deeper into one or more of those pieces, sometimes at the expense of coding, which I thought was the whole point.

## AI enters the picture

My first attempts at working with AI, back in 2023, were not good, but man, I was excited. It didn't write working code most of the time, unless I was asking for simple functions, but it was great at explaining, and I was getting a deeper understanding of the systems I worked with. At the time I was working on TAP (Tanzu Application Platform), a platform built on top of Kubernetes that helps developers build cloud-native applications. I vividly remember trying to get my head around how Kubernetes worked, and boy, it was hard, especially because it was the first time I was getting my hands dirty with infra so I had to start from scratch. AI helped me build the intuition, then understand the basic concepts, run my first containers and even write my first custom resources.

When I moved to Spain to join Datadog in 2024, AI was key to understanding the security business, as tricky as it is. It even generated actual working code in a codebase that was as large as it was complex. I was still in charge, though. Stakes were high, so I needed to understand every single byte. I was moving a bit faster and building a deeper understanding not only of the code but also the product and the business.

Then personal and family reasons forced me to quit Datadog and move back to Colombia. Here I landed at Katapult Labs, a small startup that helps other startups build successful businesses using AI as a force multiplier. AI was (and is) at the center of the business. At first I was still coding, and the job was fun because I was doing a lot of stuff I enjoyed: working on a design system, building component libraries, helping define engineering best practices and in general shape the whole engineering culture on my team. I was also helping with product decisions and taking huge ownership of the architecture, but everything was new and everything had to be built, so coding was still a big part of my day. I was coding a lot, and it was good.

Around January this year, things started to change. Models became really good, and the coding agents and their harnesses were already fixing the errors from previous iterations. I started coding less and getting less satisfaction out of it. Bugs started to pile up, because the more we delegated to AI, the shallower our understanding of the system became. Speed expectations were so high that no one paused to reflect. We just patched with more AI until the product was in good enough shape.

At this point I felt burned out. I was shipping a ton of code and reviewing a ton more, but I wasn't learning anything, and I had to use my free time to close an understanding gap that was becoming a chasm.

I went online for advice and found a completely polarized landscape and, as tends to happen with algorithms, I ended up in an echo chamber of people who didn't want to work with AI for my exact reasons: burnout, shallow understanding, doing too much for too little return, more cognitive load, amongst others. Around that time I stumbled upon Mark Erikson's post "[My Thoughts on AI, Part 1: Fears, Opinions, and Mental Journey](https://blog.isquaredsoftware.com/2026/05/ai-thoughts-part-1-fears-opinions-journey)", and something clicked. I related deeply to how he felt. Halfway through the post he starts [taming the beast](https://blog.isquaredsoftware.com/2026/05/ai-thoughts-part-1-fears-opinions-journey#part-4-taming-the-beast) but I wasn't ready to do the same yet.

## Taming the beast

I wasn't starting from zero. I have a master's degree in telematics, and my thesis was about machine learning for recommender systems, so I already knew some of the basics of how AI systems worked.[^thesis]

[^thesis]: Martinez-Pabon, Francisco, Ospina-Quintero, Juan Camilo, Ramirez-Gonzalez, Gustavo, Munoz-Organero, Mario. [Recommending Ads from Trustworthy Relationships in Pervasive Environments](https://doi.org/10.1155/2016/8593173). _Mobile Information Systems_, 2016, 8593173, 18 pages.

LLMs were a different story, and I needed to understand them. I read [^reading] and took courses [^courses] starting from how to use LLMs more effectively up to how to build agents, evaluate them and build harnesses, and suddenly I wasn't so afraid anymore. I felt something close to excitement. I started running workshops with my teammates about how LLMs work: LLMs under the hood, context management, how to leverage AI for development and design. I also started experimenting. I tried to build my [own harness](https://github.com/jcospina/slice-workflow) (and abandoned it once Claude Code added the core features I was building, shame on me), I played with local models on my machine, explored difussion models using ComfyUI, added AI to a [personal project I built](https://momo.joq.dev) to manage my family's finances, and started adding guardrails and hooks (the best addition to coding agents, if you ask me) to personal and work projects to try to enforce those same quality standards I tried to follow when I coded by hand.

[^reading]: Some of the articles I read that helped me unpack what was going on [Attention is all you need](https://arxiv.org/abs/1706.03762), [Lost in the middle](https://arxiv.org/abs/2307.03172), [Context is all you need](https://arxiv.org/pdf/2509.21361v1), [Harness design for long running application development](https://www.anthropic.com/research/harness-design-long-running-apps)

[^courses]: Practically everything from Scott Moss, Sabrina Goldfarb and Lydia Hallie on [master.dev](https://master.dev).

By going through that journey I realized AI was in fact a force multiplier and I wasn't getting replaced (not yet at least), there where still things where my expertise mattered and more importantly I could still find pleasure building software. The way things are built changed, and coding, the part that used to get me into flow, matters less now. That doesn't mean the craft is dead. Only the tools that make it possible changed.

## The craft changed but still lives

That left me with an open question: if not in code, where could I put all the care and attention to detail that made the work so satisfying in the first place? I know building products has never been about the code. What matters is the final product, providing value to users and, above all, solving problems. That doesn't mean the process can't be satisfying. A woodworker can build a perfectly functional chair and still enjoy sanding the wood. I needed to find that pleasure again.

Back in university, building UIs was what made me say "I want to become a software engineer". I sucked at it, but seeing what I was building on screen was the closest thing to that childhood dream of being a gadget inventor. I followed that path hard, first building a bunch of stuff for mobile devices (the old Nokia ones), then for smartphones and finally for the web. As the field evolved I moved more to the backend-of-the-frontend, but I still liked working on and polishing the experiences I built. So what if, now that coding is the "solved" part, I put my creative energy into making better experiences, or even reimagining what software could look like in this new age? That's where [Aluna](https://github.com/jcospina/aluna) came from.

See, Aluna is a PoC on [malleable software](https://www.inkandswitch.com/essay/malleable-software/), and it could have been a dirty, cheap site that proved the idea. There was absolutely no need to make it look like a desktop, to care for the colors, the design system or even to care about responsiveness on mobile, accessibility or animations. Yet I wanted it to look good, to like what I was building, and I wanted to care again. Not because I was going to profit from it, sell it or even try to find users for it. I just wanted to design and build the experience, and end up with something I could feel proud of, not only a working sloppy thing. I did, and on top of being proud of the result, I learned a lot while doing it.

I found out that I could use AI for the production part while reserving the creative and analytical parts for myself. There is no need to surrender everything, and to be fair, **no one was expecting me to**. That was a doomer attitude. I still have strong opinions about the ethics of how the AI business is being built, plus its environmental and political consequences, but there are better ways to address those problems than denial or complete surrender.

That new attitude also renewed my interest in the work I was doing at Katapult. I started sharing my personal projects and the lessons I learned from them. The care I used to put into code now goes into making sure our agents "care" [^linters] about the code they write, and that the experiences we design and develop are the best they can be.

[^linters]: Everytime I find an antipattern I create a new lint rule that enforces the code in the way I like. Building linters, since they are code, is also easier than ever so you can get a pretty good output by chaining a lint hook + lint rules on everything. I even have a comment budget linter to prevent my agents from filling my code with verbose comments that tend to worsen quality rather than improve it.

## There is no excuse anymore

Aluna is a personal project, and I have started more of those than I can remember. Most of them were never shared with anyone and don't exist anywhere anymore. Others I shared but never finished. Sometimes I hit a wall in my knowledge, and bridging the gap was so expensive that I would just quit, because I still wanted to spend my free time with family and friends or pursuing other interests (like playing videogames, cooking or reading).

That gap is now easier to bridge, at least on the technical side, and you can develop intuition and knowledge in new areas while you build if you are curious enough. And that's the key: being curious and an active participant while working with AI: ask, refute, have it do online research instead of working from its training data, contrast sources, ask for alternatives and, when the implementation is over, ask the whys and the hows. It will make you slower than vibe coders, but it will help you learn and grow. Even if you are not reading all the code, asking questions builds intuition and keeps your understanding of the system from going shallow.

It is also easier to be a perfectionist and still be fast. Before agents got good, you could justify not caring about the details because you needed to release the new feature fast. Polishing took time and was expensive. Some would leave performance, accessibility or even basic UX out of scope. We don't need to do that anymore. There is absolutely no excuse to not build with great quality from the start (I'm mainly talking about frontend here, but it applies to everything). For instance you can throw hard to reach web vitals at your agent and it will try hard to reach them. It will probably break stuff in the process that will need fixing, but here come the judgment and the trade-offs, the things we as humans need to sign off because the accountability is still on us.

For this site I set metrics for how the site should behave: how heavy the first page should be, how fast it has to load and a frame rate it should never drop below while running the glass effect even on low end devices. Some of those rules where then turned into guardrails that cannot be overlooked and are enforced by lint so they break builds on failure. And this is not to say you need to overly optimize an experience no ones uses (I am just launching this page BTW) or to say you don't need real user validation first. What I am saying is we can revisit all those preconceptions and rethink what is possible. You should still spend most of your time thinking on getting the right solution, but you can also have agents help you perfect that solution so your first delivery is high quality and still deliver faster than before.

Animations and visualizations are also easier to build. Creativity is the limit there. As before, you set the performance limit, the behaviour and start iterating until you get the experience you want with the quality you need. And each iteration is an opportunity to learn and understand key concepts about graphics, rendering, browser internals, performance, and what not, so next time you prompt you already know exactly what to ask instead of being vague about it amd hope for the best.

And it is precisely in the polishing, iterating and learning that I found the delight and the flow state from before. Not by coding, but by actually using the product I am building full time and putting care and attention into every single nut and bolt, making sure everything is optimized, fast, reliable, secure and looking good. Technical expertise, taste and judgement probably matters more than ever, but that expertise can now move into areas that don't necesarily involve coding. I will still read and write some code because it helps me, because I like it, because I still think it is the best way to understand how computers work and because old habits die hard. But I have come to peace with the fact that the craft changed, probably for ever, and that is not necesarily a bad thing.

## Final thoughts

For some months I grieved the loss of the craft I spent almost twenty years perfecting (university + professional life). Now I have found a different way of practicing it, and in some ways I have to start over: learn a new approach to the craft I care so much about, and perfect it all over again. My circumstances are particular. I was blessed with time to experiment, play and get over that dreadful sense of obsolescence, so what I wrote here may not be of use to everyone.

Reserve the right to be creative. Think about solutions on your own before asking the models, keep your brain active and never stop learning. Then maybe you will see AI as just another tool, a very powerful one, for doing what we engineers have always been called to do: solve problems.
