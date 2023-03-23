<p align="center">
  <a href="https://gbayarri.github.io/biomovies/">
    <img src="src/assets/logo.png" width="250" /></a>
  </a>
</p>

# biomovies

[![version](https://img.shields.io/badge/biomovies-v0.2.0-green)](https://gbayarri.github.io/biomovies/)
[![stability-experimental](https://img.shields.io/badge/stability-experimental-orange.svg)](https://github.com/emersion/stability-badges#experimental)
[![Maintenance](https://img.shields.io/badge/Maintained%3F-yes-green.svg)](https://github.com/gbayarri/biomovies-src/graphs/commit-activity)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://opensource.org/licenses/MIT)

This is the source code repo for the [biomovies](https://gbayarri.github.io/biomovies/) project.

[Biomovies](https://gbayarri.github.io/biomovies/) is a 3D biological structure video editor created by the [MMB group](https://mmb.irbbarcelona.org/) at the [IRB Barcelona](https://irbbarcelona.org/).

* [Project setup](#project-setup)
* [Development](#development)
* [Build](#build)
    * [mac](#mac)
    * [linux](#linux)
    * [windows](#windows)
* [Install](#install)
    * [mac](#mac-1)
    * [linux](#linux-1)
    * [windows](#windows-1)
* TODO (CONFIG HELP)
* [Frameworks](#frameworks)
    * [Electron JS](#electron-js)
    * [Vue JS](#vue-js)
* [Components](#components)
    * [PrimeVue](#primevue)
* [Third party libraries](#third-party-libraries)
    * [NGL Viewer](#ngl-viewer)
    * [FFMPEG WASM](#ffmpeg-wasm)
    * [Animation Timeline Control](#animation-timeline-control)
* [Links](#links)
* [Credits](#credits)
* [Copyright & licensing](#copyright--licensing)

## Project setup
```
npm install
```

## Development
```
npm run electron:serve
```

Unpack app.asar file:

```
npm install -g asar
npx asar extract /path/to/app.asar destfolder 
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

## Frameworks

Frameworks used for building this application:

### Electron JS

Electron is a free and open-source software framework developed and maintained by GitHub. The framework is designed to create desktop applications using web technologies (mainly HTML, CSS, and JavaScript, though other technologies such as frontend frameworks and Web Assembly are possible) which are rendered using a flavor of the Chromium browser engine, and a backend using the Node.js runtime environment. Additionally, it also uses various APIs to allow things such as native integration with Node services, and an Inter-process communication module.

#### Official website

https://www.electronjs.org/

#### GitHub Repository

https://github.com/electron/electron

© [Electron](https://github.com/electron). MIT License.

### Vue JS

Vue.js is a JavaScript framework for building user interfaces. It builds on top of standard HTML, CSS, and JavaScript and provides a declarative and component-based programming model that helps you efficiently develop user interfaces, be they simple or complex.

#### Official website

https://vuejs.org/

#### GitHub Repository

https://github.com/vuejs/core

© [Vue JS](https://github.com/vuejs). MIT License.

## Components

Components used to enrich and improve the user interface and the user experience:

### PrimeVue

PrimeVue is a rich set of open source UI Components for Vue. See [PrimeVue homepage](https://github.com/primefaces/primevue#:~:text=for%20Vue.%20See-,PrimeVue%20homepage,-for%20live%20showcase) for live showcase and documentation.

#### Official website

https://www.primefaces.org/primevue/

#### GitHub Repository

https://github.com/primefaces/primevue

© [Primefaces](https://github.com/primefaces). MIT License.

## Third party libraries

This application would never have been possible without using some third party libraries:

### NGL Viewer

NGL Viewer is a collection of tools for web-based molecular graphics. WebGL is employed to display molecules like proteins and DNA/RNA with a variety of representations.

#### GitHub Repository

https://github.com/nglviewer/ngl

#### Citation

* [NGL viewer: web-based molecular graphics for large complexes](http://dx.doi.org/10.1093/bioinformatics/bty419)
* [NGL Viewer: a web application for molecular visualization](http://dx.doi.org/10.1093/nar/gkv402)

© [Alexander Rose](https://github.com/arose). MIT License.

### FFMPEG WASM

FFmpeg.wasm is a pure WebAssembly / JavaScript port of FFmpeg. It enables video & audio record, convert and stream right inside browsers.

#### Official website

https://ffmpegwasm.netlify.app/

#### GitHub Repository

https://github.com/ffmpegwasm/ffmpeg.wasm

© [Wen-Chieh Wu](https://github.com/jeromewu). MIT License.

### Animation Timeline Control

Animation timeline is a TypeScript, no-dependency, canvas component designed to visualize and manipulate animation keyframes.

#### GitHub Repository

https://github.com/ievgennaida/animation-timeline-control

© [Ievgen Naida](https://github.com/ievgennaida). MIT License.

## Links

[Visit the official website](https://gbayarri.github.io/biomovies/)

[Visit the official documentation](#!)

## Credits

Genís Bayarri, Adam Hospital.

## Copyright & licensing

This software has been developed by the [MMB group](https://mmb.irbbarcelona.org) at the [IRB Barcelona](https://irbbarcelona.org).

© 2023 **Institute for Research in Biomedicine**

Licensed under the **MIT License**.