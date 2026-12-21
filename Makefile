VERSION := $(shell cat VERSION)

config ?= release
ifdef config
	ifeq (,$(filter $(config),debug release))
    $(error Unknown configuration "$(config)")
  endif
endif


BUILD_DIR := build/$(config)
DIST_DIR := dist
SRC_DIR := src
EXTENSION_JS := $(DIST_DIR)/extension.js
EXTENSION := $(BUILD_DIR)/ponylang-vscode-extension-$(VERSION).vsix
SOURCE_FILES := $(shell find $(SRC_DIR) -name *.ts)

all: $(EXTENSION)

$(EXTENSION): $(SOURCE_FILES) pony.tmLanguage .vscodeignore node_modules/.installed | $(BUILD_DIR)
	npm run vsce package -- --no-git-tag-version --out="$(BUILD_DIR)/ponylang-vscode-extension-$(VERSION).vsix" "$(VERSION)"

node_modules/.installed: package.json package-lock.json
	npm install
	touch $@

$(BUILD_DIR):
	mkdir -p $(BUILD_DIR)

clean:
	rm -rf dist build

test: node_modules/.installed
	npm run compile:tests
	npm test

.PHONY: clean test
