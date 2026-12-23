#include "Editor.h"
#include "Processor.h"
#include "PageHost.h"

PatchMindEditor::PatchMindEditor (PatchMindProcessor& p) : AudioProcessorEditor (p), proc (p) {
    setResizable (true, true);
    setResizeLimits (960, 600, 3200, 2000);
    setSize (PageHost::pageW, PageHost::pageH);
    proc.page().attachTo (this);
}
PatchMindEditor::~PatchMindEditor() { proc.page().attachTo (nullptr); }
void PatchMindEditor::resized() { for (auto* c : getChildren()) c->setBounds (getLocalBounds()); }
