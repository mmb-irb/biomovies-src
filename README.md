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