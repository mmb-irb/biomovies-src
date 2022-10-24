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

Only for arm64 (M1) mac:

```
npm run electron:build:mac
```

### linux

Only for x86 linux:

```
npm run electron:build:linux
```

### windows

Only tested in Windows 10:

```
electron:build:win
```

## Install

### mac

Common macOS installation, drag application icon to Applications folder

### linux

#### deb

Get **.deb** file

Install (be sure to put the absolute / relative path, not just the file name):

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