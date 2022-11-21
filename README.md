# biomovies

<img src="src/assets/logo.png" width="300" />

## Project setup
```
npm install
```

## Development
```
npm run electron:serve
```

## Build

### mac

For developing purposes, the following instruction only builds an **arm64 .dmg** (M1) executable. For building the **x64 .dmg** (Intel) executable, uncomment the corresponding lines in the *vue.config.js* file.

```
npm run electron:build:mac
```

### linux

For developing purposes, the following instruction only builds an **arm64 .deb** executable. In order to build **x64 .deb** installer and **x64 .AppImage** executable, uncomment the corresponding lines in the *vue.config.js* file.

```
npm run electron:build:linux
```

### windows

Only tested in Windows 10:

```
npm run electron:build:win
```

## Install

### mac

Common macOS installation, double click **.dmg** file and drag application icon into Applications folder.

### linux

#### deb

Get **.deb** file and install it (be sure to put the absolute / relative path, not just the file name):

```
sudo apt install path_to_deb_file
```

Uninstall:

```
sudo apt remove biomovies
```

#### AppImage

Double click **.AppImage** file. If not working, type on terminal:

```
chmod +x path_to_AppImage_file
./path_to_AppImage_file
```

### windows

Common Windows installation, double click **.exe** file.

# TODO

Once the project is finished, write a minihelp explaining how the *vue.config.js* file works and how to generate a single version of each OS.

## Acknowledgements

This application would never have been possible without using some third party libraries:

### NGL Viewer

NGL Viewer is a collection of tools for web-based molecular graphics. WebGL is employed to display molecules like proteins and DNA/RNA with a variety of representations.

#### GitHub Repository:

https://github.com/nglviewer/ngl

#### Citation: 

* [NGL viewer: web-based molecular graphics for large complexes](http://dx.doi.org/10.1093/bioinformatics/bty419)
* [NGL Viewer: a web application for molecular visualization](http://dx.doi.org/10.1093/nar/gkv402)

© [Alexander Rose](https://github.com/arose). MIT License.

### FFMPEG WASM

FFmpeg.wasm is a pure WebAssembly / JavaScript port of FFmpeg. It enables video & audio record, convert and stream right inside browsers.

#### Official website:

https://ffmpegwasm.netlify.app/

#### GitHub Repository:

https://github.com/ffmpegwasm/ffmpeg.wasm

© [Wen-Chieh Wu](https://github.com/jeromewu). MIT License.

### Animation Timeline Control

Animation timeline is a TypeScript, no-dependency, canvas component designed to visualize and manipulate animation keyframes.

#### GitHub Repository:

https://github.com/ievgennaida/animation-timeline-control

© [Ievgen Naida](https://github.com/ievgennaida). MIT License.

