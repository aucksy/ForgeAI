package com.mettleup.app;

/** A made-up app for the proof: it only says its name and the address it got. */
public class Main extends android.app.Activity {
  @Override protected void onCreate(android.os.Bundle b) {
    super.onCreate(b);
    android.widget.TextView t = new android.widget.TextView(this);
    t.setTextSize(24);
    t.setPadding(40, 300, 40, 40);
    t.setText("MettleUp_dummy\n" + getIntent().getDataString());
    setContentView(t);
  }
}
