---
title: Reading the Moon in shadow
description: A crater wall, a landing craft and a single bootprint. Three photographs show how much of a landscape fits inside a shadow.
published: 2026-11-20
draft: false
tags: [ Photography, Astronomy ]
hero:
  src: ../../assets/articles/lunar-light/hero.webp
  alt: A low view across Copernicus crater, with terraces and peaks catching sunlight above a floor streaked with shadow.
  caption: Across the floor of Copernicus, photographed by Lunar Orbiter 2 in 1966.
  credit: NASA
  source: https://svs.gsfc.nasa.gov/30128/
---

Cover the sky in the photograph with your hand. The ridge at the back could be a range of mountains seen from a train. Uncover it and the black above the ridge puts you back in lunar orbit. There is another way into the picture that works even with the sky covered. Follow one of the long shadows across the crater floor until it meets the peak that cast it. Now you have a direction for the Sun and a sense of how high the ground rises.

## Find the light

Start with the easiest edge you can find. A peak has a bright face on one side and a shadow stretching away on the other. Run a finger along that shadow, back toward the peak, and carry the line a little farther. Somewhere along that bearing lies the Sun. Try a second peak. The two lines should tell much the same story.

This is a good way to spend a few minutes with binoculars and a partly lit Moon. Look along the _terminator_, the boundary where day meets night. A summit can already be in sunlight while the ground around it is still dark. Through an eyepiece the effect is a small bright fleck apparently detached from everything that holds it up. [NASA’s Moon viewing tips](https://science.nasa.gov/moon/viewing-tips/) describe where to look.

> [!MARGIN]
> The terminator crosses the surface as the Sun rises and sets. The curved edge of the Moon against the sky has a different name, the **limb**.

## Borrow a familiar shape

The second photograph gives the eye a piece of equipment to work with. Eagle stands just outside the camera’s view. Its shadow reaches into the frame, past the uneven marks the crew left in the dust. Look at the outline before looking at the footprints. The sudden straight edges belong to something built in a workshop.

![The lunar module’s angular shadow stretches across dusty ground marked by astronaut tracks.](../../assets/articles/lunar-light/surface.webp)

_Eagle’s shadow from the cabin window. [NASA, Apollo 11 frame AS11-37-5505](https://images.nasa.gov/details/as11-37-5505)._

Now look back at the tracks. Some marks have distinct rims and others merge into a patch of churned soil. The light falls across all of them from much the same direction. What changes from one step to the next is the shape of the ground receiving it. A small ridge can break a straight shadow into a crooked line.

## Put a number on it

On level ground, an upright object and its shadow make two sides of a right triangle. If you know the Sun’s angle above the local horizon, you can turn a measured shadow into an estimate of the object’s height. A pencil on a flat sheet of paper is enough to try the geometry at home.

```js
function heightFromShadow(length, sunDegrees) {
	const elevation = (sunDegrees * Math.PI) / 180;
	return length * Math.tan(elevation);
}

heightFromShadow(10, 15); // about 2.68 metres
```

Here the ten metres are measured **along the ground**. Ten pixels drawn across an oblique photograph describe a distance on the image plane. To turn those pixels into metres you would need a scale and a way to account for the camera angle. A slope under the shadow would change the triangle again.

> [!MARGIN]
> Try the same ten-metre shadow with the Sun at 45 degrees. The height comes out to ten metres too. That makes a handy check on the conversion to radians.

## Return to the dust

Buzz Aldrin’s photograph of a bootprint gives us the smallest landscape of the three. The ribs pressed into the soil have bright lips and dark troughs. Cover the outer edge of the footprint and the pattern begins to look surprisingly geological.

![Parallel ridges and dark grooves inside a bootprint pressed into fine lunar soil.](../../assets/articles/lunar-light/detail.webp)

_One impression in the Sea of Tranquility. [NASA / Buzz Aldrin, Apollo 11 frame AS11-40-5878](https://science.nasa.gov/resource/apollo-11-bootprint/)._

There is a small experiment worth doing with this last picture. Turn it upside down. Give your eyes a moment to settle, then decide which ridges look raised and which look pressed in. Turn it back and trace the outline of the sole. That familiar shape does a remarkable amount of work.

> [!MARGIN]
> Keep a finger on one groove as you rotate the image. Following a single mark makes a change in perceived depth easier to notice.

A crater, a spacecraft and a boot sole occupy very different amounts of ground. On the page they each fit inside the same rectangle. What carries across those changes of scale is the habit of looking for the place where a shadow touches its source. Once you have found that place, the flat photograph starts to have a floor.
