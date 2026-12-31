---
title: "Privacy notice"
linkTitle: "Privacy"
kicker: "The project"
standfirst: "This site sets no cookies and does not follow you around the web. If you email us, an AI assistant sorts your message and may draft a reply; one of us reads every message and sends every answer."
description: "What Tetrak does with information about you: no cookies on this site, visits counted with Plausible without identifying anyone, and email to us sorted by an AI assistant, with a person reading and sending every reply."
---

<!-- This page describes what the site and the inbox actually do, so it has to
     change when they do. The places it depends on:
       - layouts/_default/baseof.html and ../functions/ (Plausible, and the
         proxy that forwards the visitor's IP address to it)
       - assets/js/app.js (the theme choice in localStorage; the search; the
         button that stops visits being counted, which is the
         analytics-opt-out shortcode)
       - the email triage routine (brief 021), which is set up outside this
         repository
     tests/site.spec.ts checks the browser-side claims: no cookies, and
     nothing in localStorage but the theme and the counting choice. -->

Tetrak is run by two people,
[Stephen Masters and Yvette Mankerian]({{< relref "/about.md" >}}). This page
says what we do with information about you, on this website and when you
write to us. We are responsible for it, and you can ask either of us about
any of it at [team@tetrak.dev](mailto:team@tetrak.dev).

## This website

### No cookies

This site sets no cookies. It carries no advertising, nothing that follows
you to other websites, and nothing embedded from a social network or a video
service. The fonts and images come from this site and not from another
company's servers.

### What your browser keeps

Two things, and each only if you ask for it.

If you use the button at the top of the page to switch between the light and
dark versions, your browser remembers the choice so that the next page looks
the same. That single word, "light" or "dark", stays in your browser and is
never sent to us.

If you use the button further down this page to stop your visits being
counted, your browser remembers that in the same way.

The search box works inside your browser, on a list of this site's pages.
What you type into it is not sent to us or to anyone else.

### Counting visits

We count visits with [Plausible](https://plausible.io/), so that we can see
which pages are read and how people find them. Plausible sets no cookies and
stores nothing in your browser. For each page you open it records:

- the address of the page, and the site that linked you to it, if there was
  one;
- your browser, your operating system and the kind of device, such as a
  phone or a computer;
- the country, region and city your connection appears to come from;
- how long the page was open and how far down it was read.

To tell one visitor from another within a single day, Plausible combines
your IP address (the number that identifies your internet connection) and
your browser's description of itself with a random value, which it replaces
and deletes every 24 hours. It does not keep the IP address. So it cannot
follow a visitor from one day to the next, or from this site to another, and
what we see is totals: we cannot tell who anyone is.

The counting script reaches Plausible through this site's own address, and
we pass your IP address on with it for the calculation above without keeping
a copy. One consequence worth saying plainly: a tool that blocks requests to
Plausible's own address will not block it here. So this button does the job
instead:

{{< analytics-opt-out >}}

The choice applies to this browser on this device, from the next page you
open. It lasts until you change it back or clear the browser's data.

Plausible is run by Plausible Insights OÜ in Estonia, which says it stores
visitor data only in the European Union. Its own account is in its
[data policy](https://plausible.io/data-policy).

### Hosting

The site is served by Cloudflare. Like any web host, Cloudflare receives
your IP address and your browser's details with each request, and uses them
to deliver the page and to protect the site from abuse. It handles that
information on our behalf, as its
[privacy policy](https://www.cloudflare.com/privacypolicy/) describes.

Links from this site to GitHub, LinkedIn, Hugging Face, PyPI and elsewhere
take you to services with privacy policies of their own.

## Writing to us {#email}

### How we handle emails sent to Tetrak

When you write to [team@tetrak.dev](mailto:team@tetrak.dev) or
[info@tetrak.dev](mailto:info@tetrak.dev), your message is delivered to both
of us, in mailboxes we keep with Google Workspace.

To help two people answer promptly, an AI assistant (Gemini, which is part
of Google Workspace) reads each new message as it arrives. It sorts the
message by topic, and for a straightforward question or a request for a
catalogue audit it prepares a draft reply. It also adds a line to the list
of open requests that the two of us keep, so that nothing is forgotten.

- **A person reads and sends every reply.** The assistant can only prepare a
  draft. It cannot send, forward or delete an email, and nothing goes out
  until one of us has checked it.
- **The assistant does not open attachments or follow links.** If you send a
  catalogue export or any other file, one of us looks at it before anything
  is done with it.
- **Your message is used to answer your enquiry, and for nothing else.** We
  do not sell your details, and we do not pass them to anyone other than the
  services named on this page, which we use to run Tetrak.

Google
[states](https://knowledge.workspace.google.com/admin/gemini/generative-ai-in-google-workspace-privacy-hub)
that what Gemini reads in a Workspace account is not reviewed by people at
Google, and is not used to train its AI models outside the account holder's
own organisation without that organisation's permission.

### If you would rather an AI assistant did not read your email

Tell us first. You might be sending personal information about living
people, for example, or material that a donor has restricted. A short email
saying so is enough, or a
[LinkedIn message to either of us]({{< relref "/services.md#contact" >}}),
and we will give you a direct address that the assistant is not set up to
read.

The assistant reads only email sent to the two addresses above. A message on
LinkedIn is held by LinkedIn under its own privacy policy.

### Where your email is kept, and for how long

Your email is stored in our Google Workspace account. One of us works in the
United Kingdom and the other in the United States, so a message to us is
read in both countries.

We keep correspondence for as long as we are in touch with you or working
with you. You can ask us to delete it at any time.

## Your rights

We follow UK and EU data protection law (the GDPR), and we apply it to
everyone who visits this site or writes to us, wherever they live.

You can ask us what we hold about you, ask for a copy of it, ask us to
correct or delete it, and object to how we use it. Write to
[team@tetrak.dev](mailto:team@tetrak.dev) and one of us will answer within a
month. There is nothing we could look up for you in the visit counts, which
do not identify anyone.

Under the GDPR, our reason for handling your email is our legitimate
interest in answering the people who write to us, and our reason for
counting visits is our legitimate interest in knowing which pages are
useful.

If you are unhappy with how we have handled your information, please tell us
so that we can put it right. You also have the right to complain to the
UK's [Information Commissioner's Office](https://ico.org.uk/make-a-complaint/),
or to the data protection authority where you live.

## Changes to this notice

If what we do changes, this page changes with it. Every earlier version is
public, in
[this page's history](https://github.com/scattercode/tetrak/commits/main/site/content/privacy.md).

This notice was last changed on 31 December 2026.
